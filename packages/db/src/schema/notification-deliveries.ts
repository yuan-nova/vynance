import { int, mysqlTable, primaryKey } from "drizzle-orm/mysql-core"
import { agendaDevices } from "./agenda"
import { users } from "./auth"
import { books, notifications } from "./books"
import { ref, timestamp } from "./columns"

export const notificationDeliveries = mysqlTable(
  "notification_deliveries",
  {
    notificationId: ref("notification_id")
      .notNull()
      .references(() => notifications.id, { onDelete: "cascade" }),
    deviceId: ref("device_id")
      .notNull()
      .references(() => agendaDevices.id, { onDelete: "cascade" }),
    bookId: ref("book_id")
      .notNull()
      .references(() => books.id),
    userId: ref("user_id")
      .notNull()
      .references(() => users.id),
    attempts: int("attempts").notNull().default(0),
    leaseUntil: timestamp("lease_until").notNull(),
    sentAt: timestamp("sent_at"),
  },
  (t) => [primaryKey({ columns: [t.notificationId, t.deviceId] })],
)
