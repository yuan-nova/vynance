import {
  activityLogs,
  advisorActions,
  advisorDialogues,
  advisorFiles,
  advisorTurns,
  agendaDeliveries,
  agendaDevices,
  agendaPreferences,
  agendas,
  assets,
  bookInvitations,
  bookMembers,
  bookSettings,
  books,
  budgetAlerts,
  categories,
  createDb,
  goalContributions,
  investmentTypes,
  monthlyPlans,
  notificationDeliveries,
  notifications,
  payslips,
  planAllocations,
  planIncomes,
  savingsGoals,
  subscriptions,
  transactions,
  users,
  wallets,
} from "@vynance/db"
import { inArray } from "drizzle-orm"
import { generateBookCode } from "../lib/book-code"
import { newId } from "../lib/id"
import { BooksRepository } from "../modules/books/books.repository"
import { BooksService } from "../modules/books/books.service"
import { makeBookRepos } from "./book-repos"
import { UnitOfWork } from "./unit-of-work"

// Fixture test integrasi ke MySQL dev (docker compose, localhost:12306, migrasi terbaru).

export const testDb = createDb(Bun.env.DATABASE_URL ?? "mysql://vynance:vynance_dev@localhost:12306/vynance")

export const testBooksService = new BooksService({
  books: new BooksRepository(testDb),
  uow: new UnitOfWork(testDb, makeBookRepos),
  newId: () => newId(),
  newCode: generateBookCode,
})

/** Buat pengguna uji (id 26 karakter) dan kembalikan id-nya. */
export async function createTestUser(id: string, email: string): Promise<string> {
  await testDb.insert(users).values({ id, name: id.slice(-4), email })
  return id
}

export async function createTestBook(userId: string, name = "Uji"): Promise<string> {
  return (await testBooksService.create({ userId }, { name })).id
}

/** Hapus semua data buku yang dibuat pengguna uji, lalu penggunanya. Urutan mengikuti FK. */
export async function cleanupUsers(userIds: string[]): Promise<void> {
  await testDb.delete(notificationDeliveries).where(inArray(notificationDeliveries.userId, userIds))
  await testDb.delete(agendaDeliveries).where(inArray(agendaDeliveries.userId, userIds))
  await testDb.delete(agendaDevices).where(inArray(agendaDevices.userId, userIds))
  await testDb.delete(agendaPreferences).where(inArray(agendaPreferences.userId, userIds))
  await testDb.delete(agendas).where(inArray(agendas.userId, userIds))
  await testDb.delete(advisorDialogues).where(inArray(advisorDialogues.userId, userIds))
  const ids = (await testDb.select({ id: books.id }).from(books).where(inArray(books.createdBy, userIds))).map(
    (r) => r.id,
  )
  await testDb.delete(advisorFiles).where(inArray(advisorFiles.userId, userIds))
  await testDb.delete(advisorActions).where(inArray(advisorActions.userId, userIds))
  await testDb.delete(advisorTurns).where(inArray(advisorTurns.userId, userIds))
  if (ids.length) {
    await testDb.delete(notificationDeliveries).where(inArray(notificationDeliveries.bookId, ids))
    await testDb.delete(agendaDeliveries).where(inArray(agendaDeliveries.bookId, ids))
    await testDb.delete(agendaPreferences).where(inArray(agendaPreferences.bookId, ids))
    await testDb.delete(agendas).where(inArray(agendas.bookId, ids))
    await testDb.delete(advisorFiles).where(inArray(advisorFiles.bookId, ids))
    await testDb.delete(advisorActions).where(inArray(advisorActions.bookId, ids))
    await testDb.delete(advisorTurns).where(inArray(advisorTurns.bookId, ids))
    await testDb.delete(bookInvitations).where(inArray(bookInvitations.bookId, ids))
    await testDb.delete(notifications).where(inArray(notifications.bookId, ids))
    await testDb.delete(budgetAlerts).where(inArray(budgetAlerts.bookId, ids))
    await testDb.delete(goalContributions).where(inArray(goalContributions.bookId, ids))
    await testDb.delete(savingsGoals).where(inArray(savingsGoals.bookId, ids))
    await testDb.delete(planAllocations).where(inArray(planAllocations.bookId, ids))
    await testDb.delete(planIncomes).where(inArray(planIncomes.bookId, ids))
    await testDb.delete(monthlyPlans).where(inArray(monthlyPlans.bookId, ids))
    await testDb.delete(payslips).where(inArray(payslips.bookId, ids))
    await testDb.delete(transactions).where(inArray(transactions.bookId, ids))
    await testDb.delete(subscriptions).where(inArray(subscriptions.bookId, ids))
    await testDb.delete(assets).where(inArray(assets.bookId, ids))
    await testDb.delete(categories).where(inArray(categories.bookId, ids))
    await testDb.delete(investmentTypes).where(inArray(investmentTypes.bookId, ids))
    await testDb.delete(wallets).where(inArray(wallets.bookId, ids))
    await testDb.delete(activityLogs).where(inArray(activityLogs.bookId, ids))
    await testDb.delete(bookSettings).where(inArray(bookSettings.bookId, ids))
    await testDb.delete(bookMembers).where(inArray(bookMembers.bookId, ids))
    await testDb.delete(books).where(inArray(books.id, ids))
  }
  await testDb.delete(users).where(inArray(users.id, userIds))
}

/** Request JSON ke app uji. */
export function jsonRequest(method: string, body?: unknown): RequestInit {
  return body === undefined
    ? { method }
    : { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) }
}

export async function dataOf<T>(res: Response): Promise<T> {
  return ((await res.json()) as { data: T }).data
}
