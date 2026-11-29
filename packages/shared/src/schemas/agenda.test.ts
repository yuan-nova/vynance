import { expect, test } from "bun:test"
import {
  type Agenda,
  agendaBulkSchema,
  agendaCalendar,
  agendaInstant,
  agendaLocalDate,
  agendaOffsetsSchema,
  agendaQuerySchema,
  agendaSettingsSchema,
  createAgendaSchema,
  DEFAULT_AGENDA_SETTINGS,
  pushSubscriptionSchema,
  shiftAgendaDate,
  shiftAgendaMonth,
  updateAgendaSchema,
} from "./agenda"

test("agenda validates dates, times, defaults, offsets and timezone", () => {
  expect(updateAgendaSchema.parse({ note: "Ubah" })).toEqual({ note: "Ubah" })
  expect(updateAgendaSchema.safeParse({ completed: true, cancelled: true }).success).toBe(false)
  expect(agendaBulkSchema.safeParse({ ids: [], action: "complete" }).success).toBe(false)
  expect(
    agendaBulkSchema.safeParse({ ids: Array(101).fill("01KTESTAGENDAAAAAAAAAAAAAAA"), action: "delete" }).success,
  ).toBe(false)
  expect(createAgendaSchema.safeParse({ title: " ", date: "2026-11-30" }).success).toBe(false)
  expect(createAgendaSchema.safeParse({ title: "Bayar", date: "2026-02-30" }).success).toBe(false)
  expect(createAgendaSchema.safeParse({ title: "Bayar", date: "2026-11-30", time: "24:00" }).success).toBe(false)
  expect(createAgendaSchema.parse({ title: " Bayar Budi ", date: "2026-11-30" })).toEqual({
    title: "Bayar Budi",
    date: "2026-11-30",
    time: null,
    kind: "activity",
    note: "",
  })
  expect(agendaOffsetsSchema.parse([5, 60, 30, 60])).toEqual([60, 30, 5])
  for (const offsets of [[0], [-1], [0.5], [43201], Array(11).fill(1)])
    expect(agendaOffsetsSchema.safeParse(offsets).success).toBe(false)
  expect(agendaSettingsSchema.safeParse({ ...DEFAULT_AGENDA_SETTINGS, timezone: "invalid" }).success).toBe(false)
  expect(agendaQuerySchema.safeParse({ from: "2026-12-02", to: "2026-12-01" }).success).toBe(false)
})
test("agenda navigation crosses months and clamps shorter months", () => {
  expect(shiftAgendaDate("2026-12-31", 1)).toBe("2027-01-01")
  expect(shiftAgendaDate("2026-12-01", -1)).toBe("2026-11-30")
  expect(shiftAgendaMonth("2026-01-31", 1)).toBe("2026-02-28")
  expect(shiftAgendaMonth("2028-01-31", 1)).toBe("2028-02-29")
})
test("agenda local date and instant cross UTC day and daylight saving", () => {
  expect(agendaInstant("2026-12-01", "00:15", "Asia/Jakarta").toISOString()).toBe("2026-11-30T17:15:00.000Z")
  expect(agendaLocalDate(new Date("2026-11-30T17:15:00Z"), "Asia/Jakarta")).toBe("2026-12-01")
  expect(agendaInstant("2026-07-01", "09:00", "America/New_York").toISOString()).toBe("2026-07-01T13:00:00.000Z")
  expect(agendaInstant("2026-12-01", "09:00", "America/New_York").toISOString()).toBe("2026-12-01T14:00:00.000Z")
})
test("calendar escapes injection, folds Unicode, and carries each reminder", () => {
  const a: Agenda = {
    id: "01KTESTAGENDAAAAAAAAAAAAAAA",
    title: "Bayar, Budi; cicilan",
    note: "Satu\r\nDua\rBEGIN:VEVENT",
    date: "2026-12-01",
    time: "09:00",
    kind: "debt",
    timezone: "Asia/Jakarta",
    offsets: [60, 30, 5],
    completed: false,
    cancelled: false,
    createdAt: "2026-11-30T00:00:00Z",
    updatedAt: "2026-11-30T00:00:00Z",
  }
  const calendar = agendaCalendar(a)
  expect(calendar).toContain("DTSTART:20261201T020000Z")
  expect(calendar).toContain("SUMMARY:Bayar\\, Budi\\; cicilan")
  expect(calendar).toContain("DESCRIPTION:Satu\\nDua\\nBEGIN:VEVENT")
  for (const minutes of a.offsets) expect(calendar).toContain(`TRIGGER:-PT${minutes}M`)
  const folded = agendaCalendar({ ...a, title: "界".repeat(80) })
  for (const line of folded.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75)
  expect(folded.replace(/\r\n /g, "")).toContain(`SUMMARY:${"界".repeat(80)}`)
  const allDay = agendaCalendar({ ...a, time: null, date: "2026-12-31" })
  expect(allDay).toContain("DTSTART;VALUE=DATE:20261231")
  expect(allDay).toContain("DTEND;VALUE=DATE:20270101")
  expect(allDay).not.toContain("BEGIN:VALARM")
})
test("push endpoints only allow supported public HTTPS providers", () => {
  const keys = { p256dh: "A".repeat(87), auth: "A".repeat(22) }
  for (const endpoint of [
    "http://fcm.googleapis.com/a",
    "https://127.0.0.1/a",
    "https://fcm.googleapis.com.attacker.test/a",
    "https://user:pass@fcm.googleapis.com/a",
    "https://fcm.googleapis.com:444/a",
  ])
    expect(pushSubscriptionSchema.safeParse({ endpoint, keys }).success).toBe(false)
  expect(pushSubscriptionSchema.safeParse({ endpoint: "https://fcm.googleapis.com/fcm/send/test", keys }).success).toBe(
    true,
  )
})
