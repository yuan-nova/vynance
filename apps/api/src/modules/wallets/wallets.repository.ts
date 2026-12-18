import { type Executor, transactions, wallets } from "@vynance/db"
import type { TxSum, TxType, WalletType } from "@vynance/shared"
import { and, asc, eq, gte, isNotNull, isNull, lte, sql, sum } from "drizzle-orm"

/** Rekening tanpa saldo; saldo dihitung di service dari TxSum (BR-01). */
type WalletRow = {
  id: string
  name: string
  type: WalletType
  icon: string
  openingBalance: bigint
  creditLimit: bigint | null
  nonOperational: boolean
  operational: boolean
  archivedAt: Date | null
}

const cols = {
  id: wallets.id,
  name: wallets.name,
  type: wallets.type,
  icon: wallets.icon,
  openingBalance: wallets.openingBalance,
  creditLimit: wallets.creditLimit,
  nonOperational: wallets.nonOperational,
  operational: wallets.operational,
  archivedAt: wallets.archivedAt,
}

// Setiap query difilter bookId dan deleted_at IS NULL (CODING-GUIDELINES §6.4).
export class WalletsRepository {
  constructor(private readonly db: Executor) {}

  list(bookId: string): Promise<WalletRow[]> {
    return this.db
      .select(cols)
      .from(wallets)
      .where(and(eq(wallets.bookId, bookId), isNull(wallets.deletedAt)))
      .orderBy(asc(wallets.createdAt), asc(wallets.id))
  }

  async findById(bookId: string, id: string): Promise<WalletRow | null> {
    const [row] = await this.db
      .select(cols)
      .from(wallets)
      .where(and(eq(wallets.bookId, bookId), eq(wallets.id, id), isNull(wallets.deletedAt)))
      .limit(1)
    return row ?? null
  }

  /** Σ jumlah transaksi per rekening per tipe, untuk sumber (wallet_id) dan tujuan transfer (to_wallet_id). */
  async txSums(bookId: string, walletId?: string): Promise<TxSum[]> {
    const base = and(eq(transactions.bookId, bookId), isNull(transactions.deletedAt))
    const from = await this.db
      .select({ walletId: transactions.walletId, type: transactions.type, total: sum(transactions.amount) })
      .from(transactions)
      .where(walletId ? and(base, eq(transactions.walletId, walletId)) : base)
      .groupBy(transactions.walletId, transactions.type)
    const to = await this.db
      .select({ walletId: sql<string>`${transactions.toWalletId}`, total: sum(transactions.amount) })
      .from(transactions)
      .where(
        and(
          base,
          eq(transactions.type, "transfer"),
          walletId ? eq(transactions.toWalletId, walletId) : isNotNull(transactions.toWalletId),
        ),
      )
      .groupBy(transactions.toWalletId)
    return [
      ...from.map((r) => ({
        walletId: r.walletId,
        type: r.type as TxType,
        direction: "from" as const,
        total: BigInt(r.total ?? "0"),
      })),
      ...to.map((r) => ({
        walletId: r.walletId,
        type: "transfer" as const,
        direction: "to" as const,
        total: BigInt(r.total ?? "0"),
      })),
    ]
  }

  /**
   * Uang yang keluar dari rekening non-operasional (mis. tabungan) dalam rentang tanggal: pengeluaran
   * langsung dan transfer ke rekening operasional. Transfer antar-rekening non-operasional tidak dihitung.
   */
  async nonOperationalOutflow(bookId: string, from: string, to: string): Promise<bigint> {
    const [row] = await this.db
      .select({ total: sum(transactions.amount) })
      .from(transactions)
      .innerJoin(wallets, and(eq(wallets.id, transactions.walletId), eq(wallets.bookId, bookId)))
      .where(
        and(
          eq(transactions.bookId, bookId),
          isNull(transactions.deletedAt),
          eq(wallets.nonOperational, true),
          gte(transactions.txDate, from),
          lte(transactions.txDate, to),
          sql`(${transactions.type} = 'expense' OR (${transactions.type} = 'transfer' AND NOT EXISTS (
            SELECT 1 FROM ${wallets} w2 WHERE w2.id = ${transactions.toWalletId} AND w2.is_non_operational
          )))`,
        ),
      )
    return BigInt(row?.total ?? "0")
  }

  async hasTransactions(bookId: string, walletId: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: transactions.id })
      .from(transactions)
      .where(
        and(
          eq(transactions.bookId, bookId),
          isNull(transactions.deletedAt),
          sql`(${transactions.walletId} = ${walletId} OR ${transactions.toWalletId} = ${walletId})`,
        ),
      )
      .limit(1)
    return Boolean(row)
  }

  async insert(v: {
    id: string
    bookId: string
    name: string
    type: WalletType
    icon: string
    openingBalance: bigint
    creditLimit: bigint | null
    nonOperational: boolean
    operational: boolean
    createdBy: string
  }): Promise<void> {
    await this.db.insert(wallets).values(v)
  }

  async update(
    bookId: string,
    id: string,
    patch: Partial<{
      name: string
      type: WalletType
      icon: string
      openingBalance: bigint
      creditLimit: bigint | null
      nonOperational: boolean
      operational: boolean
    }>,
  ): Promise<void> {
    await this.db
      .update(wallets)
      .set(patch)
      .where(and(eq(wallets.bookId, bookId), eq(wallets.id, id), isNull(wallets.deletedAt)))
  }

  /** BR-35: arsip (at) atau aktifkan lagi (null). Saldo dan riwayat tidak berubah. */
  async setArchived(bookId: string, id: string, at: Date | null): Promise<void> {
    await this.db
      .update(wallets)
      .set({ archivedAt: at })
      .where(and(eq(wallets.bookId, bookId), eq(wallets.id, id), isNull(wallets.deletedAt)))
  }

  async softDelete(bookId: string, id: string, at: Date): Promise<void> {
    await this.db
      .update(wallets)
      .set({ deletedAt: at })
      .where(and(eq(wallets.bookId, bookId), eq(wallets.id, id), isNull(wallets.deletedAt)))
  }
}
