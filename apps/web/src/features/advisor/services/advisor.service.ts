import {
  type AdvisorAttachment,
  type AdvisorConsent,
  type AdvisorSettings,
  advisorAttachmentSchema,
  advisorConsentSchema,
  advisorHistorySchema,
  advisorSettingsSchema,
} from "@vynance/shared"
import { api } from "@/lib/api-client"
import { ensureOk } from "@/lib/api-error"

const a = api.books[":bookId"].advisor

export async function fetchConsent(bookId: string): Promise<AdvisorConsent> {
  const res = await a.consent.$get({ param: { bookId } })
  await ensureOk(res)
  return advisorConsentSchema.parse((await res.json()).data)
}

export async function saveConsent(bookId: string, consent: boolean): Promise<AdvisorConsent> {
  const res = await a.consent.$put({ param: { bookId }, json: { consent } })
  await ensureOk(res)
  return advisorConsentSchema.parse((await res.json()).data)
}

export async function fetchContext(bookId: string): Promise<string> {
  const res = await a.context.$get({ param: { bookId } })
  await ensureOk(res)
  return (await res.json()).data.text
}

/** Tanya; potongan jawaban (teks biasa) diteruskan ke `onChunk` saat tiba. */
export async function askAdvisor(
  bookId: string,
  question: string,
  onChunk: (text: string) => void,
  signal?: AbortSignal,
): Promise<void> {
  const res = await fetch(`/api/v1/books/${bookId}/advisor/ask`, {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ question }),
    signal,
  })
  await ensureOk(res)
  const reader = res.body?.getReader()
  if (!reader) return
  const decoder = new TextDecoder()
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    onChunk(decoder.decode(value, { stream: true }))
  }
}

export async function fetchAdvisorHistory(bookId: string) {
  const res = await a.history.$get({ param: { bookId } })
  await ensureOk(res)
  return advisorHistorySchema.parse((await res.json()).data)
}
export async function clearAdvisorHistory(bookId: string) {
  const res = await a.history.$delete({ param: { bookId } })
  await ensureOk(res)
}
export async function decideAdvisorAction(bookId: string, id: string, decision: "confirm" | "cancel") {
  const res =
    decision === "confirm"
      ? await a.actions[":id"].confirm.$post({ param: { bookId, id } })
      : await a.actions[":id"].cancel.$post({ param: { bookId, id } })
  await ensureOk(res)
  return advisorHistorySchema.parse((await res.json()).data)
}
export async function readAdvisorImage(bookId: string, image: string) {
  const res = await a.image.$post({ param: { bookId }, json: { image } })
  await ensureOk(res)
  return (await res.json()).data.text
}
export async function sendAdvisorChat(
  bookId: string,
  question: string,
  attachments: AdvisorAttachment[],
  signal?: AbortSignal,
) {
  const res = await a.chat.$post({ param: { bookId }, json: { question, attachments } }, { init: { signal } })
  await ensureOk(res)
  return res.text()
}

export async function uploadAdvisorFile(bookId: string, file: File, text: string) {
  const form = new FormData()
  form.set("file", file)
  form.set("text", text)
  const res = await fetch(`/api/v1/books/${bookId}/advisor/files`, {
    method: "POST",
    credentials: "include",
    body: form,
  })
  await ensureOk(res)
  return advisorAttachmentSchema.parse((await res.json()).data)
}
export async function fetchAdvisorFile(bookId: string, id: string) {
  const res = await a.files[":id"].$get({ param: { bookId, id } })
  await ensureOk(res)
  return res.blob()
}

export const advisorFileUrl = (bookId: string, id: string) => `/api/v1/books/${bookId}/advisor/files/${id}`

export async function fetchAdvisorSettings(bookId: string) {
  const res = await a.settings.$get({ param: { bookId } })
  await ensureOk(res)
  return advisorSettingsSchema.parse((await res.json()).data)
}
export async function saveAdvisorSettings(bookId: string, settings: AdvisorSettings) {
  const res = await a.settings.$put({ param: { bookId }, json: settings })
  await ensureOk(res)
  return advisorSettingsSchema.parse((await res.json()).data)
}
