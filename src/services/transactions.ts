import { eq } from 'drizzle-orm'
import { transactions } from '../db/schema.ts'
import { adjustBalance } from '../models/accounts.ts'
import { getRawTransaction } from '../models/transactions.ts'
import { autoCategorize } from './categorizer.ts'
import type { Db } from '../db/index.ts'
import {
  insertTransactionSchema,
  updateTransactionSchema,
  importBatchSchema,
} from '../models/schemas.ts'
import type {
  InsertTransaction,
  UpdateTransaction,
  ImportBatch,
} from '../models/schemas.ts'
import { createHash } from 'node:crypto'

// ─────────────────────────────────────────────────────────────────────────────
// Create
// ─────────────────────────────────────────────────────────────────────────────

export const addTransaction = (db: Db, input: InsertTransaction) => {
  const data = insertTransactionSchema.parse(input)
  const categoryId =
    data.categoryId ?? autoCategorize(db, data.description) ?? undefined

  return db.transaction((tx) => {
    const created = tx
      .insert(transactions)
      .values({ ...data, categoryId })
      .returning()
      .get()

    applyBalanceEffect(tx, created.type, created.amount, {
      fromAccountId: created.fromAccountId ?? undefined,
      toAccountId: created.toAccountId ?? undefined,
    })

    return created
  })
}

// ─────────────────────────────────────────────────────────────────────────────
// Update  (metadata only — amount/type/accounts require delete + recreate)
// ─────────────────────────────────────────────────────────────────────────────

export const editTransaction = (
  db: Db,
  id: number,
  input: UpdateTransaction,
) => {
  const parsed = updateTransactionSchema.parse(input)
  const data = Object.fromEntries(
    (Object.entries(parsed) as [string, unknown][]).filter(([, v]) => v !== undefined),
  ) as Partial<typeof transactions.$inferInsert>

  if (Object.keys(data).length === 0) return null

  return db
    .update(transactions)
    .set(data)
    .where(eq(transactions.id, id))
    .returning()
    .get()
}

// ─────────────────────────────────────────────────────────────────────────────
// Delete  (reverses balance before removal)
// ─────────────────────────────────────────────────────────────────────────────

export const removeTransaction = (db: Db, id: number) =>
  db.transaction((tx) => {
    const existing = getRawTransaction(db, id)
    if (!existing) return null

    applyBalanceEffect(tx, existing.type, -existing.amount, {
      fromAccountId: existing.fromAccountId ?? undefined,
      toAccountId: existing.toAccountId ?? undefined,
    })

    return (
      tx
        .delete(transactions)
        .where(eq(transactions.id, id))
        .returning()
        .get() ?? null
    )
  })

// ─────────────────────────────────────────────────────────────────────────────
// Bulk import  (idempotent via SHA-256 hash dedup)
// ─────────────────────────────────────────────────────────────────────────────

const toDecimalStr = (n: number): string => {
  const s = String(n)
  if (!s.includes('e') && !s.includes('E')) return s // fast path — normal amounts
  return n.toFixed(20).replace(/\.?0+$/, '')
}

export interface ImportResult {
  imported: number
  skipped: number
  failed: number
  errors: Array<{ row: number; message: string }>
}

export const importTransactions = (
  db: Db,
  input: ImportBatch,
): ImportResult => {
  const { rows, accountId } = importBatchSchema.parse(input)
  const result: ImportResult = {
    imported: 0,
    skipped: 0,
    failed: 0,
    errors: [],
  }

  return db.transaction((tx) => {
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i]

      const hash = createHash('sha256')
        .update(
          `${row.date}|${toDecimalStr(row.amount)}|${row.description}|${accountId}`,
        )
        .digest('hex')

      const alreadyExists = tx
        .select({ id: transactions.id })
        .from(transactions)
        .where(eq(transactions.importedHash, hash))
        .get()

      if (alreadyExists) {
        result.skipped++
        continue
      }

      try {
        const type = row.amount < 0 ? ('expense' as const) : ('income' as const)
        const amount = Math.abs(row.amount)
        const catId = autoCategorize(db, row.description) ?? undefined

        const created = tx
          .insert(transactions)
          .values({
            date: row.date,
            amount,
            description: row.description,
            fromAccountId: type === 'expense' ? accountId : undefined,
            toAccountId: type === 'income' ? accountId : undefined,
            categoryId: catId,
            type,
            isRecurring: false,
            tags: [],
            importedHash: hash,
          })
          .returning()
          .get()

        applyBalanceEffect(tx, type, amount, {
          fromAccountId: created.fromAccountId ?? undefined,
          toAccountId: created.toAccountId ?? undefined,
        })

        result.imported++
      } catch (err) {
        result.failed++
        result.errors.push({ row: i, message: String(err) })
      }
    }

    return result
  })
}

// ─────────────────────────────────────────────────────────────────────────────
// Internal: balance arithmetic — one place, exhaustive over all types
// ─────────────────────────────────────────────────────────────────────────────

type TxClient = Parameters<Parameters<Db['transaction']>[0]>[0]

const applyBalanceEffect = (
  tx: TxClient,
  type: 'expense' | 'income' | 'transfer',
  amount: number,
  {
    fromAccountId,
    toAccountId,
  }: { fromAccountId?: number; toAccountId?: number },
) => {
  switch (type) {
    case 'expense':
      if (fromAccountId) adjustBalance(tx, fromAccountId, -amount)
      break
    case 'income':
      if (toAccountId) adjustBalance(tx, toAccountId, amount)
      break
    case 'transfer':
      if (fromAccountId) adjustBalance(tx, fromAccountId, -amount)
      if (toAccountId) adjustBalance(tx, toAccountId, amount)
      break
  }
}
