import { describe, expect, test } from "bun:test"
import { createLangfuse } from "./langfuse"
import { createOpenRouterAsk, LlmError, parseSse } from "./llm"

function stream(parts: string[]): ReadableStream<Uint8Array> {
  const enc = new TextEncoder()
  return new ReadableStream({
    start(c) {
      for (const p of parts) c.enqueue(enc.encode(p))
      c.close()
    },
  })
}

describe("parseSse", () => {
  test("menggabung baris terpotong, melewati komentar, berhenti di [DONE]", async () => {
    const body = stream([
      ": OPENROUTER PROCESSING\n\n",
      'data: {"choices":[{"delta":{"content":"Ha"}}]}\n\ndata: {"choi',
      'ces":[{"delta":{"content":"lo"},"finish_reason":"stop"}]}\n\n',
      'data: {"choices":[],"usage":{"prompt_tokens":3}}\n\ndata: [DONE]\n\n',
      'data: {"choices":[{"delta":{"content":"x"}}]}\n\n',
    ])
    const out = []
    for await (const c of parseSse(body)) out.push(c)
    expect(out.map((c) => c.choices?.[0]?.delta?.content ?? null)).toEqual(["Ha", "lo", null])
    expect(out[2]?.usage?.prompt_tokens).toBe(3)
  })
})

describe("createLangfuse", () => {
  test("mati tanpa kunci", () => {
    expect(
      createLangfuse({ publicKey: undefined, secretKey: "s", baseUrl: "x", captureContent: false, environment: "dev" }),
    ).toBeNull()
  })

  test("tanpa captureContent, isi prompt tidak dikirim", async () => {
    const calls: string[] = []
    const fetchFn = (async (_u: string, init: RequestInit) => {
      calls.push(String(init.body))
      return new Response("{}", { status: 207 })
    }) as unknown as typeof fetch
    const t = createLangfuse({
      publicKey: "pk",
      secretKey: "sk",
      baseUrl: "https://lf/",
      captureContent: false,
      environment: "dev",
      fetchFn,
    })
    t?.generation({
      name: "advisor.ask",
      model: "m",
      startTime: new Date(),
      endTime: new Date(),
      input: "aset bersih 123",
      output: "jawaban rahasia",
      level: "DEFAULT",
    })
    await Bun.sleep(0)
    expect(calls).toHaveLength(1)
    expect(calls[0]).not.toContain("aset bersih")
    expect(calls[0]).not.toContain("rahasia")
    const span = JSON.parse(calls[0] ?? "{}").resourceSpans[0].scopeSpans[0].spans[0]
    expect(span.attributes).toContainEqual({ key: "langfuse.environment", value: { stringValue: "dev" } })
    expect(span.attributes).toContainEqual({ key: "langfuse.observation.type", value: { stringValue: "generation" } })
    expect(span.traceId).toMatch(/^[0-9a-f]{32}$/)
    expect(span.spanId).toMatch(/^[0-9a-f]{16}$/)
  })
})

test("Langfuse menandai trace dan generation produksi", () => {
  let payload = ""
  const tracer = createLangfuse({
    publicKey: "pk",
    secretKey: "sk",
    baseUrl: "https://lf",
    captureContent: false,
    environment: "prod",
    fetchFn: (async (_url: unknown, init: RequestInit) => {
      payload = String(init.body)
      return new Response("{}", { status: 207 })
    }) as unknown as typeof fetch,
  })
  tracer?.generation({
    name: "advisor.ask",
    model: "m",
    startTime: new Date(),
    endTime: new Date(),
    input: "private",
    output: "private",
    level: "DEFAULT",
  })
  const span = JSON.parse(payload).resourceSpans[0].scopeSpans[0].spans[0]
  expect(span.attributes).toContainEqual({ key: "langfuse.environment", value: { stringValue: "prod" } })
})

const successStream = () =>
  new Response(
    stream([
      'data: {"model":"actual/free-model","choices":[{"delta":{"content":"Halo"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n',
    ]),
  )

test("provider kustom memakai endpoint dan model konfigurasi tanpa parameter OpenRouter", async () => {
  let endpoint = ""
  let payload: Record<string, unknown> = {}
  const ask = createOpenRouterAsk({
    apiKey: "test",
    model: "deepseek-flash",
    visionModel: "deepseek-flash",
    baseUrl: "https://router.example/v1/",
    tracer: null,
    fetchFn: (async (url: unknown, init: RequestInit) => {
      endpoint = String(url)
      payload = JSON.parse(String(init.body))
      return successStream()
    }) as unknown as typeof fetch,
  })
  if (ask)
    for await (const _chunk of ask("system", "question", ["data:image/png;base64,test"])) {
      /* consume */
    }
  expect(endpoint).toBe("https://router.example/v1/chat/completions")
  expect(payload.model).toBe("deepseek-flash")
  expect(payload).not.toHaveProperty("usage")
  expect(payload.messages).toEqual([
    { role: "system", content: "system" },
    {
      role: "user",
      content: [
        { type: "text", text: "question" },
        // biome-ignore lint/style/useNamingConvention: OpenAI-compatible API field.
        { type: "image_url", image_url: { url: "data:image/png;base64,test" } },
      ],
    },
  ])
})

test("provider kustom tidak mencoba model fallback khusus OpenRouter pada 429", async () => {
  let calls = 0
  const ask = createOpenRouterAsk({
    apiKey: "test",
    model: "example/model:free",
    baseUrl: "https://router.example/v1",
    tracer: null,
    fetchFn: (async () => {
      calls++
      return new Response("{}", { status: 429 })
    }) as unknown as typeof fetch,
  })
  let error: unknown
  try {
    if (ask)
      for await (const _chunk of ask("s", "q")) {
        /* consume */
      }
  } catch (e) {
    error = e
  }
  expect(error).toBeInstanceOf(LlmError)
  expect(calls).toBe(1)
})

test("429 pada model gratis mencoba router gratis dan mencatat model aktual", async () => {
  const models: string[] = []
  let recorded = ""
  const ask = createOpenRouterAsk({
    apiKey: "test",
    model: "example/model:free",
    tracer: {
      generation: (g) => {
        recorded = g.model
      },
    },
    fetchFn: (async (_url: unknown, init: RequestInit) => {
      models.push(JSON.parse(String(init.body)).model)
      return models.length === 1 ? new Response("{}", { status: 429 }) : successStream()
    }) as unknown as typeof fetch,
  })
  const answer: string[] = []
  if (ask) for await (const chunk of ask("system", "question")) answer.push(chunk)
  expect(models).toEqual(["example/model:free", "openrouter/free"])
  expect(answer.join("")).toBe("Halo")
  expect(recorded).toBe("actual/free-model")
})

test("kuota router habis memberi pesan 429 dan berhenti setelah dua request", async () => {
  let calls = 0
  const ask = createOpenRouterAsk({
    apiKey: "test",
    model: "example/model:free",
    tracer: null,
    fetchFn: (async () => {
      calls++
      return new Response("{}", { status: 429 })
    }) as unknown as typeof fetch,
  })
  let error: unknown
  try {
    if (ask)
      for await (const _chunk of ask("s", "q")) {
        /* consume */
      }
  } catch (e) {
    error = e
  }
  expect(error).toBeInstanceOf(LlmError)
  expect((error as Error).message).toContain("kuota")
  expect(calls).toBe(2)
})

test("penolakan akses tidak memicu fallback", async () => {
  let calls = 0
  const ask = createOpenRouterAsk({
    apiKey: "test",
    model: "example/model:free",
    tracer: null,
    fetchFn: (async () => {
      calls++
      return new Response("{}", { status: 401 })
    }) as unknown as typeof fetch,
  })
  let error: unknown
  try {
    if (ask)
      for await (const _chunk of ask("s", "q")) {
        /* consume */
      }
  } catch (e) {
    error = e
  }
  expect(error).toBeInstanceOf(LlmError)
  expect(calls).toBe(1)
})

test("riwayat dikirim sebagai pesan user/assistant berurutan, juga saat fallback", async () => {
  const requests: { messages: { role: string; content: unknown }[] }[] = []
  const ask = createOpenRouterAsk({
    apiKey: "test",
    model: "test/free:free",
    tracer: null,
    fetchFn: (async (_url: unknown, init: RequestInit) => {
      requests.push(JSON.parse(String(init.body)))
      return requests.length === 1 ? new Response("{}", { status: 429 }) : successStream()
    }) as unknown as typeof fetch,
  })
  if (ask)
    for await (const _text of ask("system", "tunai", undefined, [
      { role: "user", content: "Catat struk kopi Rp12000, 4 Juli 2026" },
      { role: "assistant", content: "Dibayar dari rekening mana?" },
    ])) {
      /* consume */
    }
  expect(requests).toHaveLength(2)
  for (const request of requests)
    expect(request.messages).toEqual([
      { role: "system", content: "system" },
      { role: "user", content: "Catat struk kopi Rp12000, 4 Juli 2026" },
      { role: "assistant", content: "Dibayar dari rekening mana?" },
      { role: "user", content: "tunai" },
    ])
})
