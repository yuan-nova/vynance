import { zValidator } from "@hono/zod-validator"
import {
  agendaBulkSchema,
  agendaQuerySchema,
  agendaSettingsSchema,
  createAgendaSchema,
  pushSubscriptionSchema,
  updateAgendaSchema,
} from "@vynance/shared"
import { Hono } from "hono"
import type { AppEnv } from "../../lib/app-env"
import { created, noContent, ok } from "../../lib/respond"
import { validationHook } from "../../lib/validation"
import type { AgendaService } from "./agenda.service"
export const agendaRoutes = (svc: AgendaService) =>
  new Hono<AppEnv>()
    .get("/", zValidator("query", agendaQuerySchema, validationHook), async (c) => {
      const q = c.req.valid("query")
      return ok(c, await svc.list(c.var.ctx, q.from, q.to))
    })
    .post("/", zValidator("json", createAgendaSchema, validationHook), async (c) =>
      created(c, await svc.create(c.var.ctx, c.req.valid("json"))),
    )
    .get("/settings", async (c) => ok(c, await svc.settings(c.var.ctx)))
    .post("/bulk", zValidator("json", agendaBulkSchema, validationHook), async (c) =>
      ok(c, await svc.bulk(c.var.ctx, c.req.valid("json"))),
    )
    .put("/settings", zValidator("json", agendaSettingsSchema, validationHook), async (c) =>
      ok(c, await svc.saveSettings(c.var.ctx, c.req.valid("json"))),
    )
    .get("/push", (c) => ok(c, svc.pushConfig()))
    .post("/push/status", zValidator("json", pushSubscriptionSchema, validationHook), async (c) =>
      ok(c, await svc.pushStatus(c.var.ctx, c.req.valid("json"))),
    )
    .post("/push", zValidator("json", pushSubscriptionSchema, validationHook), async (c) => {
      await svc.subscribe(c.var.ctx, c.req.valid("json"))
      return noContent(c)
    })
    .delete("/push", zValidator("json", pushSubscriptionSchema, validationHook), async (c) => {
      await svc.unsubscribe(c.var.ctx, c.req.valid("json"))
      return noContent(c)
    })
    .patch("/:id", zValidator("json", updateAgendaSchema, validationHook), async (c) =>
      ok(c, await svc.update(c.var.ctx, c.req.param("id"), c.req.valid("json"))),
    )
    .delete("/:id", async (c) => {
      await svc.remove(c.var.ctx, c.req.param("id"))
      return noContent(c)
    })
    .post("/:id/restore", async (c) => {
      await svc.restore(c.var.ctx, c.req.param("id"))
      return noContent(c)
    })
