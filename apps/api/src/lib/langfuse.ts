import type { LlmTracer } from "@vynance/shared"
import { logger } from "./logger"

type Options = {
  publicKey: string | undefined
  secretKey: string | undefined
  baseUrl: string
  /** false = isi prompt dan jawaban (data keuangan pengguna) tidak dikirim, hanya metrik. */
  captureContent: boolean
  environment: "dev" | "prod" | "test"
  fetchFn?: typeof fetch
}

const HIDDEN = "[tidak direkam]"

/**
 * Pencatat observabilitas LLM ke Langfuse lewat OTLP HTTP JSON (TSD §12).
 * Fire-and-forget: kegagalan Langfuse hanya dicatat di log, tidak pernah menggagalkan jawaban.
 */
export function createLangfuse(o: Options): LlmTracer | null {
  if (!o.publicKey || !o.secretKey) return null
  const auth = `Basic ${btoa(`${o.publicKey}:${o.secretKey}`)}`
  const send = o.fetchFn ?? fetch
  const url = `${o.baseUrl.replace(/\/$/, "")}/api/public/otel/v1/traces`
  return {
    generation(g) {
      const traceId = crypto.randomUUID().replaceAll("-", "")
      const attributes: Record<string, string> = {
        "langfuse.trace.name": g.name,
        "langfuse.environment": o.environment,
        "langfuse.observation.type": "generation",
        "langfuse.observation.model.name": g.model,
        "langfuse.observation.level": g.level,
        "langfuse.observation.input": o.captureContent ? JSON.stringify(g.input) : HIDDEN,
        "langfuse.observation.output": o.captureContent ? g.output : HIDDEN,
      }
      if (g.statusMessage) attributes["langfuse.observation.status_message"] = g.statusMessage
      if (g.usage)
        attributes["langfuse.observation.usage_details"] = JSON.stringify({
          input: g.usage.input,
          output: g.usage.output,
        })
      if (g.usage?.totalCost !== undefined)
        attributes["langfuse.observation.cost_details"] = JSON.stringify({ total: g.usage.totalCost })
      const payload = {
        resourceSpans: [
          {
            resource: { attributes: [{ key: "service.name", value: { stringValue: "vynance-api" } }] },
            scopeSpans: [
              {
                scope: { name: "vynance.llm" },
                spans: [
                  {
                    traceId,
                    spanId: crypto.randomUUID().replaceAll("-", "").slice(0, 16),
                    name: g.name,
                    kind: 3,
                    startTimeUnixNano: (BigInt(g.startTime.getTime()) * 1_000_000n).toString(),
                    endTimeUnixNano: (BigInt(g.endTime.getTime()) * 1_000_000n).toString(),
                    attributes: Object.entries(attributes).map(([key, stringValue]) => ({
                      key,
                      value: { stringValue },
                    })),
                    status: { code: g.level === "ERROR" ? 2 : 1 },
                  },
                ],
              },
            ],
          },
        ],
      }
      send(url, {
        method: "POST",
        headers: { authorization: auth, "content-type": "application/json", "x-langfuse-ingestion-version": "4" },
        body: JSON.stringify(payload),
      })
        .then((r) => {
          if (!r.ok) logger.warn("langfuse menolak", { status: r.status })
        })
        .catch((e: unknown) => logger.warn("langfuse tidak terjangkau", { error: String(e) }))
    },
  }
}
