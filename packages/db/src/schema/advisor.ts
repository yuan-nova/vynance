import type { AdvisorContext, AdvisorDialogue } from "@vynance/shared"
import { customType, index, int, json, mysqlEnum, mysqlTable, primaryKey, text, varchar } from "drizzle-orm/mysql-core"
import { users } from "./auth"
import { books } from "./books"
import { id, ref, timestamp } from "./columns"
export const advisorDialogues = mysqlTable(
  "advisor_dialogues",
  {
    bookId: ref("book_id")
      .notNull()
      .references(() => books.id),
    userId: ref("user_id")
      .notNull()
      .references(() => users.id),
    version: int("version").notNull().default(0),
    state: json("state").$type<AdvisorDialogue>().notNull(),
    context: json("context").$type<AdvisorContext>(),
    contextVersion: int("context_version").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.bookId, t.userId] })],
)
export const advisorTurns = mysqlTable(
  "advisor_turns",
  {
    id: id().primaryKey(),
    bookId: ref("book_id")
      .notNull()
      .references(() => books.id),
    userId: ref("user_id")
      .notNull()
      .references(() => users.id),
    question: text("question").notNull(),
    answer: text("answer").notNull(),
    attachments: json("attachments").$type<{ name: string; text: string; fileId?: string }[]>().notNull(),
    createdAt: timestamp("created_at").notNull(),
  },
  (t) => [index("advisor_turns_owner_idx").on(t.bookId, t.userId, t.createdAt)],
)
export const advisorActions = mysqlTable(
  "advisor_actions",
  {
    id: id().primaryKey(),
    turnId: ref("turn_id")
      .notNull()
      .references(() => advisorTurns.id, { onDelete: "cascade" }),
    bookId: ref("book_id")
      .notNull()
      .references(() => books.id),
    userId: ref("user_id")
      .notNull()
      .references(() => users.id),
    name: varchar("name", { length: 80 }).notNull(),
    title: varchar("title", { length: 200 }).notNull(),
    details: json("details").$type<Record<string, unknown>>().notNull(),
    args: json("args").$type<Record<string, unknown>>().notNull(),
    status: mysqlEnum("status", ["pending", "running", "done", "failed", "cancelled"]).notNull().default("pending"),
    error: text("error"),
    createdAt: timestamp("created_at").notNull(),
  },
  (t) => [index("advisor_actions_owner_idx").on(t.bookId, t.userId, t.turnId)],
)

const fileBytes = customType<{ data: Uint8Array; driverData: Buffer }>({
  dataType: () => "mediumblob",
  toDriver: (value) => Buffer.from(value),
  fromDriver: (value) => new Uint8Array(value),
})
export const advisorFiles = mysqlTable(
  "advisor_files",
  {
    id: id().primaryKey(),
    bookId: ref("book_id")
      .notNull()
      .references(() => books.id),
    userId: ref("user_id")
      .notNull()
      .references(() => users.id),
    name: varchar("name", { length: 180 }).notNull(),
    mime: varchar("mime", { length: 120 }).notNull(),
    size: int("size").notNull(),
    text: text("text").notNull(),
    data: fileBytes("data").notNull(),
    createdAt: timestamp("created_at").notNull(),
  },
  (t) => [index("advisor_files_owner_idx").on(t.bookId, t.userId)],
)
