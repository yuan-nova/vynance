import { zValidator } from "@hono/zod-validator"
import { advisorChatRequestSchema, advisorQuestionSchema, advisorSettingsSchema, idSchema } from "@vynance/shared"
import { Hono } from "hono"
import { bodyLimit } from "hono/body-limit"
import { stream } from "hono/streaming"
import { z } from "zod"
import type { AppEnv } from "../../lib/app-env"
import { AppError, ValidationError } from "../../lib/errors"
import { LlmError } from "../../lib/llm"
import { logger } from "../../lib/logger"
import { ok } from "../../lib/respond"
import { validationHook } from "../../lib/validation"
import type { AdvisorService } from "./advisor.service"

/** `/books/:bookId/advisor` (FR-100, PB-11). Jawaban berupa text/plain yang di-stream. */
export const advisorRoutes = (svc: AdvisorService) =>
  new Hono<AppEnv>()
    .use("/chat", bodyLimit({ maxSize: 512 * 1024 }))
    .post(
      "/image",
      bodyLimit({ maxSize: 8 * 1024 * 1024 }),
      zValidator(
        "json",
        z
          .object({
            image: z
              .string()
              .max(7_000_000)
              .regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/),
          })
          .strict(),
        validationHook,
      ),
      async (c) => ok(c, { text: await svc.chat.readImage(c.var.ctx, c.req.valid("json").image) }),
    )
    .post("/files", bodyLimit({ maxSize: 11 * 1024 * 1024 }), async (c) => {
      const body = await c.req.parseBody()
      if (!(body.file instanceof File) || typeof body.text !== "string") throw new ValidationError("file")
      return ok(c, await svc.chat.upload(c.var.ctx, body.file, body.text))
    })
    .get("/files/:id", zValidator("param", z.object({ id: idSchema }), validationHook), async (c) => {
      const file = await svc.chat.file(c.var.ctx, c.req.valid("param").id)
      return c.body(new Uint8Array(file.data), 200, {
        "content-type": file.mime,
        "content-length": String(file.size),
        "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`,
        "cache-control": "private, no-store",
        "x-content-type-options": "nosniff",
        "content-security-policy": "sandbox; default-src 'none'",
      })
    })
    .get("/settings", async (c) => ok(c, await svc.chat.settings(c.var.ctx)))
    .put("/settings", zValidator("json", advisorSettingsSchema, validationHook), async (c) =>
      ok(c, await svc.chat.saveSettings(c.var.ctx, c.req.valid("json"))),
    )
    .get("/history", async (c) => ok(c, await svc.chat.history(c.var.ctx)))
    .delete("/history", async (c) => {
      await svc.chat.clear(c.var.ctx)
      return ok(c, { cleared: true })
    })
    .post("/actions/:id/confirm", zValidator("param", z.object({ id: idSchema }), validationHook), async (c) =>
      ok(c, await svc.chat.execute(c.var.ctx, c.req.valid("param").id)),
    )
    .post("/actions/:id/cancel", zValidator("param", z.object({ id: idSchema }), validationHook), async (c) =>
      ok(c, await svc.chat.cancel(c.var.ctx, c.req.valid("param").id)),
    )
    .post("/chat", zValidator("json", advisorChatRequestSchema, validationHook), async (c) => {
      const input = c.req.valid("json")
      const chunks = await svc.chat.ask(c.var.ctx, input.question, input.attachments)
      c.header("content-type", "text/plain; charset=utf-8")
      c.header("cache-control", "no-store")
      return stream(c, async (output) => {
        // Free providers can pause while queuing/reasoning. Keep the HTTP stream alive.
        const heartbeat = setInterval(() => {
          void output.write("\n").catch(() => clearInterval(heartbeat))
        }, 5000)
        output.onAbort(() => clearInterval(heartbeat))
        try {
          for await (const text of chunks) await output.write(text)
        } catch (e) {
          await output.write(
            e instanceof LlmError || e instanceof AppError ? e.message : "Jawaban gagal disiapkan. Coba lagi.",
          )
        } finally {
          clearInterval(heartbeat)
        }
      })
    })
    .get("/consent", async (c) => ok(c, await svc.consent(c.var.ctx)))
    .put("/consent", zValidator("json", z.object({ consent: z.boolean() }).strict(), validationHook), async (c) =>
      ok(c, await svc.setConsent(c.var.ctx, c.req.valid("json").consent)),
    )
    .get("/context", async (c) => ok(c, { text: await svc.context(c.var.ctx) }))
    .post("/ask", zValidator("json", advisorQuestionSchema, validationHook), async (c) => {
      // Error persetujuan/konfigurasi dilempar sebelum stream dibuka → amplop error biasa.
      const chunks = await svc.ask(c.var.ctx, c.req.valid("json").question)
      c.header("content-type", "text/plain; charset=utf-8")
      c.header("cache-control", "no-store")
      return stream(c, async (s) => {
        const heartbeat = setInterval(() => {
          void s.write("\n").catch(() => clearInterval(heartbeat))
        }, 5000)
        s.onAbort(() => clearInterval(heartbeat))
        try {
          for await (const t of chunks) await s.write(t)
        } catch (e) {
          logger.error("advisor gagal", { err: e instanceof Error ? e.name : "unknown" })
          await s.write(`\n\n[${e instanceof LlmError ? e.message : "Jawaban terputus. Coba lagi sebentar lagi."}]`)
        } finally {
          clearInterval(heartbeat)
        }
      })
    })
