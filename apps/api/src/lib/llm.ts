import type { AskLlm, LlmTracer } from "@vynance/shared"
import { logger } from "./logger"

const imageContent = (url: string) => ({
  type: "image_url",
  // biome-ignore lint/style/useNamingConvention: OpenRouter API field.
  image_url: { url },
})
const DEFAULT_BASE_URL = "https://openrouter.ai/api/v1"
// Ruang untuk jawaban dan usulan aksi terstruktur, termasuk analisis dokumen.
const MAX_TOKENS = 4000
const REFUSED = "\n\nMaaf, pertanyaan ini belum bisa dijawab."

// Bentuk respons OpenRouter (snake_case dari API).
type Usage = {
  // biome-ignore lint/style/useNamingConvention: nama field API OpenRouter.
  prompt_tokens?: number
  // biome-ignore lint/style/useNamingConvention: nama field API OpenRouter.
  completion_tokens?: number
  cost?: number
}
type Choice = {
  delta?: { content?: string | null }
  // biome-ignore lint/style/useNamingConvention: nama field API OpenRouter.
  finish_reason?: string | null
}
type Chunk = {
  model?: string
  choices?: Choice[]
  usage?: Usage
  error?: { message?: string }
}

/** Mengurai body SSE OpenRouter (format OpenAI) menjadi objek chunk. Baris komentar `:` dilewati. */
export async function* parseSse(body: ReadableStream<Uint8Array>): AsyncGenerator<Chunk> {
  const decoder = new TextDecoder()
  let buf = ""
  for await (const part of body) {
    buf += decoder.decode(part, { stream: true })
    let nl = buf.indexOf("\n")
    while (nl >= 0) {
      const line = buf.slice(0, nl).trim()
      buf = buf.slice(nl + 1)
      nl = buf.indexOf("\n")
      if (!line.startsWith("data:")) continue
      const data = line.slice(5).trim()
      if (data === "[DONE]") return
      yield JSON.parse(data) as Chunk
    }
  }
}

export class LlmError extends Error {
  constructor(readonly status: number) {
    super(
      status === 429
        ? "Model AI sedang penuh atau kuota habis. Coba lagi beberapa saat."
        : status === 401 || status === 403
          ? "Akses penyedia AI ditolak. Periksa API key dan izin model."
          : status === 402
            ? "Kredit penyedia AI tidak mencukupi. Periksa saldo OpenRouter."
            : "Penyedia AI sedang bermasalah. Coba lagi beberapa saat.",
    )
  }
}

type Options = {
  apiKey: string | undefined
  model: string
  tracer: LlmTracer | null
  fetchFn?: typeof fetch
  visionModel?: string
  baseUrl?: string
}

/**
 * Penyedia LLM untuk AI advisor (ADR 0006): OpenRouter, di-stream lewat fetch.
 * Tiap panggilan dicatat ke Langfuse bila tracer aktif.
 */
export function createOpenRouterAsk({
  apiKey,
  model,
  tracer,
  fetchFn = fetch,
  baseUrl = DEFAULT_BASE_URL,
  visionModel = "nvidia/nemotron-3.5-super-vl:free",
}: Options): AskLlm | null {
  if (!apiKey) return null
  const endpoint = `${baseUrl.replace(/\/+$/, "")}/chat/completions`
  const isOpenRouter = new URL(endpoint).hostname === "openrouter.ai"
  return async function* ask(system, user, images, history = []) {
    const messages = [
      { role: "system", content: system },
      ...history,
      { role: "user", content: images?.length ? [{ type: "text", text: user }, ...images.map(imageContent)] : user },
    ]
    const started = new Date()
    let activeModel = images?.length ? visionModel : model
    let output = ""
    let finish: string | null = null
    let usage: Usage | undefined
    let failed: string | undefined
    try {
      const request = (selectedModel: string) =>
        fetchFn(endpoint, {
          method: "POST",
          signal: AbortSignal.timeout(90_000),
          headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json", "x-title": "Vynance" },
          body: JSON.stringify({
            model: selectedModel,
            stream: true,
            // biome-ignore lint/style/useNamingConvention: nama parameter API OpenRouter.
            max_tokens: MAX_TOKENS,
            ...(isOpenRouter ? { usage: { include: true } } : {}),
            messages,
          }),
        })
      let res = await request(activeModel)
      // Retry only a rejected free-model request, never a partially delivered answer or a paid model.
      if (isOpenRouter && res.status === 429 && activeModel.endsWith(":free")) {
        await res.body?.cancel()
        activeModel = "openrouter/free"
        logger.warn("model gratis penuh, mencoba router gratis", { model, fallback: activeModel })
        res = await request(activeModel)
      }
      if (!res.ok || !res.body) throw new LlmError(res.status)
      for await (const chunk of parseSse(res.body)) {
        if (chunk.model) activeModel = chunk.model
        if (chunk.error) throw new Error(chunk.error.message ?? "openrouter stream error")
        if (chunk.usage) usage = chunk.usage
        const choice = chunk.choices?.[0]
        if (choice?.finish_reason) finish = choice.finish_reason
        const text = choice?.delta?.content
        if (text) {
          output += text
          yield text
        }
      }
      if (!output && finish !== "content_filter") throw new LlmError(502)
      if (finish === "content_filter") yield REFUSED
      if (finish === "length") yield "…"
    } catch (e) {
      failed = e instanceof Error ? e.message : String(e)
      logger.error("llm gagal", { model, error: failed })
      throw e
    } finally {
      tracer?.generation({
        name: images?.length ? "advisor.ocr" : "advisor.ask",
        model: activeModel,
        startTime: started,
        endTime: new Date(),
        input: messages,
        output,
        usage: usage && { input: usage.prompt_tokens, output: usage.completion_tokens, totalCost: usage.cost },
        level: failed ? "ERROR" : "DEFAULT",
        statusMessage: failed ?? finish ?? undefined,
      })
    }
  }
}
