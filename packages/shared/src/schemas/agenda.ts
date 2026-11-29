import { z } from "zod"
import { dateOnlySchema } from "../date"
import { idSchema } from "./me"

export const agendaOffsetsSchema = z
  .array(z.number().int().min(1).max(43200))
  .max(10)
  .transform((v) => [...new Set(v)].sort((a, b) => b - a))
export const agendaTimeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
export const agendaTimezoneSchema = z
  .string()
  .max(80)
  .refine((v) => {
    try {
      new Intl.DateTimeFormat("en", { timeZone: v })
      return true
    } catch {
      return false
    }
  }, "Zona waktu tidak dikenal")
export const agendaSettingsSchema = z
  .object({
    dailyEnabled: z.boolean(),
    dailyTime: agendaTimeSchema,
    offsets: agendaOffsetsSchema,
    timezone: agendaTimezoneSchema,
  })
  .strict()
export type AgendaSettings = z.infer<typeof agendaSettingsSchema>
export const DEFAULT_AGENDA_SETTINGS: AgendaSettings = {
  dailyEnabled: true,
  dailyTime: "07:00",
  offsets: [60, 30, 5],
  timezone: "Asia/Jakarta",
}
export const createAgendaSchema = z
  .object({
    title: z.string().trim().min(1).max(180),
    note: z.string().trim().max(4000).default(""),
    date: dateOnlySchema,
    time: agendaTimeSchema.nullable().default(null),
    kind: z.enum(["activity", "bill", "debt", "receivable"]).default("activity"),
    offsets: agendaOffsetsSchema.optional(),
  })
  .strict()
// Patch fields must not carry create defaults: a note edit must retain time/kind.
export const updateAgendaSchema = z
  .object({
    title: createAgendaSchema.shape.title.optional(),
    note: z.string().trim().max(4000).optional(),
    date: dateOnlySchema.optional(),
    time: agendaTimeSchema.nullable().optional(),
    kind: z.enum(["activity", "bill", "debt", "receivable"]).optional(),
    offsets: agendaOffsetsSchema.optional(),
    completed: z.boolean().optional(),
    cancelled: z.boolean().optional(),
  })
  .strict()
  .refine((v) => !(v.completed && v.cancelled), {
    path: ["cancelled"],
    message: "Agenda tidak bisa selesai dan batal sekaligus.",
  })
export type CreateAgendaInput = z.infer<typeof createAgendaSchema>
export type UpdateAgendaInput = z.infer<typeof updateAgendaSchema>
export const agendaSchema = createAgendaSchema.extend({
  id: idSchema,
  offsets: agendaOffsetsSchema,
  completed: z.boolean(),
  cancelled: z.boolean().default(false),
  timezone: agendaTimezoneSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type Agenda = z.infer<typeof agendaSchema>
export function agendaStatus(agenda: Pick<Agenda, "completed" | "cancelled">): "active" | "completed" | "cancelled" {
  return agenda.cancelled ? "cancelled" : agenda.completed ? "completed" : "active"
}
export function shiftAgendaDate(date: string, days: number): string {
  const at = new Date(`${date}T12:00:00Z`)
  at.setUTCDate(at.getUTCDate() + days)
  return at.toISOString().slice(0, 10)
}
export function shiftAgendaMonth(date: string, direction: number): string {
  const at = new Date(`${date}T12:00:00Z`)
  const day = at.getUTCDate()
  at.setUTCDate(1)
  at.setUTCMonth(at.getUTCMonth() + direction)
  const end = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + 1, 0)).getUTCDate()
  at.setUTCDate(Math.min(day, end))
  return at.toISOString().slice(0, 10)
}
export const agendaListSchema = z.object({ items: z.array(agendaSchema) })
export const agendaBulkSchema = z
  .object({
    ids: z
      .array(idSchema)
      .min(1)
      .max(100)
      .transform((v) => [...new Set(v)]),
    action: z.enum(["complete", "cancel", "delete", "restore", "reopen"]),
  })
  .strict()
export type AgendaBulkInput = z.infer<typeof agendaBulkSchema>
export const agendaQuerySchema = z
  .object({ from: dateOnlySchema, to: dateOnlySchema })
  .refine((v) => v.from <= v.to, { path: ["to"], message: "Tanggal akhir harus setelah tanggal awal" })
export const pushSubscriptionSchema = z
  .object({
    endpoint: z
      .url()
      .max(2048)
      .refine((v) => {
        const u = new URL(v)
        return (
          u.protocol === "https:" &&
          !u.username &&
          !u.password &&
          !u.port &&
          (u.hostname === "fcm.googleapis.com" ||
            u.hostname === "updates.push.services.mozilla.com" ||
            u.hostname === "web.push.apple.com" ||
            u.hostname.endsWith(".push.apple.com") ||
            u.hostname.endsWith(".notify.windows.com"))
        )
      }, "Layanan push tidak didukung"),
    keys: z
      .object({ p256dh: z.string().regex(/^[A-Za-z0-9_-]{87}$/), auth: z.string().regex(/^[A-Za-z0-9_-]{22}$/) })
      .strict(),
  })
  .strict()
export type AgendaPushSubscription = z.infer<typeof pushSubscriptionSchema>
export type AgendaPushDevice = AgendaPushSubscription & { id: string; userId: string }
export type AgendaReminderSource = { agenda: Agenda; bookId: string; userId: string }
export type AgendaDailySource = { settings: AgendaSettings; bookId: string; userId: string }
export type AgendaPushPayload = { title: string; body: string; tag: string; url: string }
export type SendAgendaPush = (
  subscription: AgendaPushSubscription,
  payload: AgendaPushPayload,
) => Promise<"sent" | "expired">

export function agendaLocalDate(at: Date, timezone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(at)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ""
  return `${get("year")}-${get("month")}-${get("day")}`
}
export function agendaInstant(date: string, time: string, timezone: string): Date {
  const target = Date.parse(`${date}T${time}:00Z`)
  let instant = target
  for (let i = 0; i < 4; i++) {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(instant))
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00"
    const local = Date.parse(
      `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}:${get("second")}Z`,
    )
    const delta = target - local
    if (!delta) break
    instant += delta
  }
  return new Date(instant)
}
export function agendaCalendar(agenda: Agenda): string {
  const escapeCalendar = (v: string) =>
    v
      .replace(/\\/g, "\\\\")
      .replace(/\r\n|\r|\n/g, "\\n")
      .replace(/;/g, "\\;")
      .replace(/,/g, "\\,")
  const stamp = (v: Date) =>
    v
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d{3}/, "")
  const start = agenda.time ? agendaInstant(agenda.date, agenda.time, agenda.timezone) : null
  const nextDay = new Date(`${agenda.date}T00:00:00Z`)
  nextDay.setUTCDate(nextDay.getUTCDate() + 1)
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Vynance//Agenda//ID",
    "BEGIN:VEVENT",
    `UID:${agenda.id}@vynance`,
    `DTSTAMP:${stamp(new Date(agenda.updatedAt))}`,
    start ? `DTSTART:${stamp(start)}` : `DTSTART;VALUE=DATE:${agenda.date.replace(/-/g, "")}`,
    `SUMMARY:${escapeCalendar(agenda.title)}`,
    `DESCRIPTION:${escapeCalendar(agenda.note)}`,
  ]
  if (!start) lines.push(`DTEND;VALUE=DATE:${nextDay.toISOString().slice(0, 10).replace(/-/g, "")}`)
  if (start)
    for (const minutes of agenda.offsets)
      lines.push(
        "BEGIN:VALARM",
        "ACTION:DISPLAY",
        `DESCRIPTION:${escapeCalendar(agenda.title)}`,
        `TRIGGER:-PT${minutes}M`,
        "END:VALARM",
      )
  lines.push("END:VEVENT", "END:VCALENDAR")
  // Fold by UTF-8 octets, including continuation whitespace (RFC 5545).
  return `${lines
    .map((line) => {
      let out = "",
        count = 0
      for (const char of line) {
        const cp = char.codePointAt(0) ?? 0
        const size = cp < 128 ? 1 : cp < 2048 ? 2 : cp < 65536 ? 3 : 4
        if (count + size > 75) {
          out += "\r\n "
          count = 1
        }
        out += char
        count += size
      }
      return out
    })
    .join("\r\n")}\r\n`
}
