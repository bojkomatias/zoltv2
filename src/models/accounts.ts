import { eq, sql } from 'drizzle-orm'
import { accounts } from '../db/schema.ts'
import type { Db, Tx } from '../db/index.ts'
import {
  insertAccountSchema,
  updateAccountSchema,
  netWorthSchema,
} from './schemas.ts'
import type { InsertAccount, UpdateAccount, NetWorth } from './schemas.ts'

// ─────────────────────────────────────────────────────────────────────────────
// Queries
// ─────────────────────────────────────────────────────────────────────────────

export const getAllAccounts = (db: Db) =>
  db.select().from(accounts).where(eq(accounts.isActive, true)).all()

export const getAccountById = (db: Db, id: number) =>
  db.select().from(accounts).where(eq(accounts.id, id)).get()

// ─────────────────────────────────────────────────────────────────────────────
// Mutations  (all inputs validated before hitting the DB)
// ─────────────────────────────────────────────────────────────────────────────

export const createAccount = (db: Db, input: InsertAccount) => {
  const data = insertAccountSchema.parse(input)
  return db.insert(accounts).values(data).returning().get()
}

export const updateAccount = (db: Db, id: number, input: UpdateAccount) => {
  const data = updateAccountSchema.parse(input)
  return db
    .update(accounts)
    .set(data)
    .where(eq(accounts.id, id))
    .returning()
    .get()
}

export const deleteAccount = (db: Db, id: number) =>
  db
    .update(accounts)
    .set({ isActive: false })
    .where(eq(accounts.id, id))
    .returning()
    .get()

// Internal: called inside transaction service to keep account balance in sync.
// Drizzle doesn't support `col + ?` in .set() for SQLite, so we use sql``.
export const adjustBalance = (db: Db | Tx, id: number, delta: number) =>
  db
    .update(accounts)
    .set({ balance: sql`${accounts.balance} + ${delta}` })
    .where(eq(accounts.id, id))
    .run()

// ─────────────────────────────────────────────────────────────────────────────
// Analytics
// ─────────────────────────────────────────────────────────────────────────────

export const getNetWorth = (db: Db): NetWorth => {
  const rows = getAllAccounts(db)

  const byType: Record<string, number> = {}
  let total = 0

  for (const acc of rows) {
    // Credit balances are liabilities — negate them for net worth
    const contribution = acc.type === 'credit' ? -acc.balance : acc.balance
    byType[acc.type] = (byType[acc.type] ?? 0) + contribution
    total += contribution
  }

  return netWorthSchema.parse({
    total,
    byType,
    accounts: rows.map((a) => ({
      id: a.id,
      name: a.name,
      type: a.type,
      balance: a.balance,
      currency: a.currency,
      icon: a.icon,
      color: a.color,
    })),
  })
}
