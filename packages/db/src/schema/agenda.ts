import type { AgendaPushSubscription, AgendaSettings } from "@vynance/shared"
import { boolean, char, index, json, mysqlTable, text, uniqueIndex, varchar } from "drizzle-orm/mysql-core"
import { users } from "./auth"
import { books } from "./books"
import { id, ref, timestamp, timestamps } from "./columns"

export const agendas = mysqlTable(
  "agendas",
  {
    id: id().primaryKey(),
    bookId: ref("book_id")
      .notNull()
      .references(() => books.id),
    userId: ref("user_id")
      .notNull()
      .references(() => users.id),
    title: varchar("title", { length: 180 }).notNull(),
    note: text("note").notNull(),
    date: char("date", { length: 10 }).notNull(),
    time: char("time", { length: 5 }),
    kind: varchar("kind", { length: 20 }).notNull(),
    offsets: json("offsets").$type<number[]>().notNull(),
    timezone: varchar("timezone", { length: 80 }).notNull(),
    completed: boolean("completed").notNull().default(false),
    cancelled: boolean("cancelled").notNull().default(false),
    ...timestamps,
  },
  (t) => [index("agendas_owner_date_idx").on(t.bookId, t.userId, t.date)],
)
export const agendaPreferences = mysqlTable(
  "agenda_preferences",
  {
    id: id().primaryKey(),
    bookId: ref("book_id")
      .notNull()
      .references(() => books.id),
    userId: ref("user_id")
      .notNull()
      .references(() => users.id),
    settings: json("settings").$type<AgendaSettings>().notNull(),
  },
  (t) => [uniqueIndex("agenda_preferences_owner_uq").on(t.bookId, t.userId)],
)
export const agendaDevices = mysqlTable(
  "agenda_devices",
  {
    id: id().primaryKey(),
    userId: ref("user_id")
      .notNull()
      .references(() => users.id),
    endpointHash: char("endpoint_hash", { length: 64 }).notNull(),
    subscription: json("subscription").$type<AgendaPushSubscription>().notNull(),
    createdAt: timestamps.createdAt,
  },
  (t) => [uniqueIndex("agenda_devices_endpoint_uq").on(t.endpointHash)],
)
export const agendaDeliveries = mysqlTable("agenda_deliveries", {
  key: varchar("event_key", { length: 191 }).primaryKey(),
  bookId: ref("book_id")
    .notNull()
    .references(() => books.id),
  userId: ref("user_id")
    .notNull()
    .references(() => users.id),
  sentAt: timestamp("sent_at"),
  leaseUntil: timestamp("lease_until").notNull(),
})
