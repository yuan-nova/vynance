import {
  type Agenda,
  type AgendaBulkInput,
  type AgendaSettings,
  agendaCalendar,
  agendaListSchema,
  agendaSchema,
  agendaSettingsSchema,
  type CreateAgendaInput,
  pushSubscriptionSchema,
  type UpdateAgendaInput,
} from "@vynance/shared"
import { api } from "@/lib/api-client"
import { ensureOk } from "@/lib/api-error"

const b = api.books[":bookId"].agenda
function pushPayload(subscription: PushSubscription) {
  const { endpoint, keys } = subscription.toJSON()
  return pushSubscriptionSchema.parse({ endpoint, keys })
}
export async function fetchAgenda(bookId: string, date: string) {
  return fetchAgendaRange(bookId, date, date)
}
export async function fetchAgendaRange(bookId: string, from: string, to: string) {
  const r = await b.$get({ param: { bookId }, query: { from, to } })
  await ensureOk(r)
  return agendaListSchema.parse((await r.json()).data)
}
export async function bulkAgenda(bookId: string, input: AgendaBulkInput) {
  const r = await b.bulk.$post({ param: { bookId }, json: input })
  await ensureOk(r)
  return (await r.json()).data
}
export async function fetchAgendaSettings(bookId: string) {
  const r = await b.settings.$get({ param: { bookId } })
  await ensureOk(r)
  return agendaSettingsSchema.parse((await r.json()).data)
}
export async function saveAgendaSettings(bookId: string, input: AgendaSettings) {
  const r = await b.settings.$put({ param: { bookId }, json: input })
  await ensureOk(r)
  return agendaSettingsSchema.parse((await r.json()).data)
}
export async function createAgenda(bookId: string, input: CreateAgendaInput) {
  const r = await b.$post({ param: { bookId }, json: input })
  await ensureOk(r)
  return agendaSchema.parse((await r.json()).data)
}
export async function updateAgenda(bookId: string, id: string, input: UpdateAgendaInput) {
  const r = await b[":id"].$patch({ param: { bookId, id }, json: input })
  await ensureOk(r)
  return agendaSchema.parse((await r.json()).data)
}
export async function removeAgenda(bookId: string, id: string) {
  const r = await b[":id"].$delete({ param: { bookId, id } })
  await ensureOk(r)
}
export function downloadAgenda(agenda: Agenda) {
  const url = URL.createObjectURL(new Blob([agendaCalendar(agenda)], { type: "text/calendar;charset=utf-8" }))
  const link = document.createElement("a")
  link.href = url
  link.download = `agenda-${agenda.date}.ics`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}
export function pushSupported() {
  return (
    typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window
  )
}
export async function pushStatus(bookId: string) {
  if (!pushSupported()) return "unsupported"
  if (Notification.permission === "denied") return "denied"
  const registration = await navigator.serviceWorker.getRegistration()
  const subscription = await registration?.pushManager.getSubscription()
  if (!subscription) return "disabled"
  const r = await b.push.status.$post({ param: { bookId }, json: pushPayload(subscription) })
  await ensureOk(r)
  return (await r.json()).data.enabled ? "enabled" : "disabled"
}
export async function restoreAgenda(bookId: string, id: string) {
  const r = await b[":id"].restore.$post({ param: { bookId, id } })
  await ensureOk(r)
}
export async function enableAgendaPush(bookId: string) {
  if (!pushSupported())
    throw new Error(
      "Browser ini belum mendukung notifikasi. Di iPhone, tambahkan Vynance ke Home Screen lalu buka dari sana.",
    )
  // Request permission directly from the user's click, before any network await (Safari).
  const permission = await Notification.requestPermission()
  if (permission !== "granted") throw new Error("Izinkan notifikasi Vynance melalui pengaturan browser HP.")
  const r = await b.push.$get({ param: { bookId } })
  await ensureOk(r)
  const { publicKey } = (await r.json()).data
  if (!publicKey) throw new Error("Pengiriman notifikasi belum diaktifkan di server.")
  const registration = await navigator.serviceWorker.register("/sw.js")
  await navigator.serviceWorker.ready
  const decoded = atob(publicKey.replace(/-/g, "+").replace(/_/g, "/"))
  const key = Uint8Array.from(decoded, (c) => c.charCodeAt(0))
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }))
  const saved = await b.push.$post({ param: { bookId }, json: pushPayload(subscription) })
  await ensureOk(saved)
}
export async function disableAgendaPush(bookId: string) {
  const registration = await navigator.serviceWorker.getRegistration()
  const subscription = await registration?.pushManager.getSubscription()
  if (!subscription) return
  const r = await b.push.$delete({ param: { bookId }, json: pushPayload(subscription) })
  await ensureOk(r)
  await subscription.unsubscribe()
}
