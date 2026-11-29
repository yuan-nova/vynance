import { sql } from "drizzle-orm"
import { boolean, char, date, index, int, json, mysqlTable, uniqueIndex, varchar } from "drizzle-orm/mysql-core"
import { users } from "./auth"
import { audit, basisPoints, id, ref, timestamp, timestamps } from "./columns"

// Buku = tenant (TSD §5.2). Tabel global: books, book_members, book_invitations.

export const books = mysqlTable(
  "books",
  {
    id: id().primaryKey(),
    code: char("code", { length: 8 }).notNull(),
    name: varchar("name", { length: 40 }).notNull(),
    purgeAfter: timestamp("purge_after"),
    ...audit,
  },
  (t) => [uniqueIndex("books_code_uq").on(t.code)],
)

export const bookMembers = mysqlTable(
  "book_members",
  {
    id: id().primaryKey(),
    bookId: ref("book_id")
      .notNull()
      .references(() => books.id),
    userId: ref("user_id")
      .notNull()
      .references(() => users.id),
    joinedAt: timestamp("joined_at").notNull().default(sql`(CURRENT_TIMESTAMP(3))`),
    leftAt: timestamp("left_at"),
    ...audit,
  },
  (t) => [
    uniqueIndex("book_members_book_user_uq").on(t.bookId, t.userId),
    index("book_members_user_left_idx").on(t.userId, t.leftAt),
  ],
)

export const bookSettings = mysqlTable("book_settings", {
  bookId: ref("book_id")
    .primaryKey()
    .references(() => books.id),
  passiveIncomeTargetBp: basisPoints("passive_income_target_bp").notNull().default(3000),
  educationInflationBp: basisPoints("education_inflation_bp").notNull().default(1200),
  budgetAlertEnabled: boolean("budget_alert_enabled").notNull().default(true),
  /** Mulai haul zakat maal (PB-08, BRD §9 no. 11). Diperbarui saat pembayaran dicatat. */
  zakatHaulStart: date("zakat_haul_start", { mode: "string" }),
  ...audit,
})

export const activityLogs = mysqlTable(
  "activity_logs",
  {
    id: id().primaryKey(),
    bookId: ref("book_id")
      .notNull()
      .references(() => books.id),
    actorId: ref("actor_id")
      .notNull()
      .references(() => users.id),
    action: varchar("action", { length: 40 }).notNull(),
    entityType: varchar("entity_type", { length: 40 }).notNull(),
    entityId: ref("entity_id"),
    summary: json("summary").$type<Record<string, string>>(),
    createdAt: timestamps.createdAt,
  },
  (t) => [index("activity_logs_book_created_idx").on(t.bookId, t.createdAt)],
)

/** Undangan lewat tautan (BR-50, TSD §5.4). Hanya hash SHA-256 token yang disimpan. */
export const bookInvitations = mysqlTable(
  "book_invitations",
  {
    id: id().primaryKey(),
    bookId: ref("book_id")
      .notNull()
      .references(() => books.id),
    tokenHash: char("token_hash", { length: 64 }).notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    usedAt: timestamp("used_at"),
    usedBy: ref("used_by").references(() => users.id),
    revokedAt: timestamp("revoked_at"),
    ...audit,
  },
  (t) => [
    uniqueIndex("book_invitations_token_uq").on(t.tokenHash),
    index("book_invitations_book_expires_idx").on(t.bookId, t.expiresAt),
  ],
)

/**
 * Notifikasi per anggota (PB-12 langkah 6, BR-11). Teks dibentuk saat ditampilkan dari `data`
 * tanpa nominal, jadi aman untuk mode privasi.
 */
export const notifications = mysqlTable(
  "notifications",
  {
    id: id().primaryKey(),
    bookId: ref("book_id")
      .notNull()
      .references(() => books.id),
    userId: ref("user_id")
      .notNull()
      .references(() => users.id),
    kind: varchar("kind", { length: 32 }).notNull(),
    data: json("data").$type<Record<string, string>>().notNull(),
    readAt: timestamp("read_at"),
    advisorShownAt: timestamp("advisor_shown_at"),
    dedupeKey: varchar("dedupe_key", { length: 100 }),
    createdAt: timestamps.createdAt,
  },
  (t) => [
    index("notifications_user_book_idx").on(t.userId, t.bookId, t.createdAt),
    uniqueIndex("notifications_dedupe_uq").on(t.bookId, t.userId, t.dedupeKey),
  ],
)

/** Satu peringatan per kategori per bulan per ambang; UNIQUE mencegah dobel saat dua anggota mencatat bersamaan. */
export const budgetAlerts = mysqlTable(
  "budget_alerts",
  {
    id: id().primaryKey(),
    bookId: ref("book_id")
      .notNull()
      .references(() => books.id),
    categoryId: ref("category_id").notNull(),
    month: char("month", { length: 7 }).notNull(),
    thresholdBp: int("threshold_bp").notNull(),
    createdAt: timestamps.createdAt,
  },
  (t) => [uniqueIndex("budget_alerts_uq").on(t.bookId, t.categoryId, t.month, t.thresholdBp)],
)
