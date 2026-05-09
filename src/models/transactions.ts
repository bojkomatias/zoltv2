import { eq, and, or, gte, lte, like, sql, desc, inArray } from 'drizzle-orm'
import { transactions, accounts, categories } from '../db/schema.ts'
import type { Db } from '../db/index.ts'
import {
  transactionFilterSchema,
  monthlySummarySchema,
  categorySpendSchema,
} from './schemas.ts'
import type {
  TransactionFilter,
  MonthlySummary,
  CategorySpend,
  AnalyticsFilter,
} from './schemas.ts'

// ─────────────────────────────────────────────────────────────────────────────
// Rich join result used by the TUI
// ─────────────────────────────────────────────────────────────────────────────

export const txColumns = {
  id: transactions.id,
  date: transactions.date,
  amount: transactions.amount,
  description: transactions.description,
  fromAccountId: transactions.fromAccountId,
  toAccountId: transactions.toAccountId,
  categoryId: transactions.categoryId,
  type: transactions.type,
  isRecurring: transactions.isRecurring,
  recurringRule: transactions.recurringRule,
  tags: transactions.tags,
  note: transactions.note,
  importedHash: transactions.importedHash,
  originalAmount: transactions.originalAmount,
  originalCurrency: transactions.originalCurrency,
  bankStatus: transactions.bankStatus,
  createdAt: transactions.createdAt,
  // joined
  categoryName: categories.name,
  categoryIcon: categories.icon,
  categoryColor: categories.color,
  fromAccountName: sql<string>`fa.name`.as('from_account_name'),
  toAccountName: sql<string>`ta.name`.as('to_account_name'),
}

// ─────────────────────────────────────────────────────────────────────────────
// Queries
// ─────────────────────────────────────────────────────────────────────────────

export const getTransactions = (
  db: Db,
  rawFilter: Partial<TransactionFilter> = {},
) => {
  const filter = transactionFilterSchema.parse(rawFilter)
  const from = db
    .select(txColumns)
    .from(transactions)
    .leftJoin(categories, eq(categories.id, transactions.categoryId))
    .leftJoin(
      sql`${accounts} AS fa`,
      sql`fa.id = ${transactions.fromAccountId}`,
    )
    .leftJoin(sql`${accounts} AS ta`, sql`ta.id = ${transactions.toAccountId}`)

  const conditions = []

  if (filter.accountId) {
    conditions.push(
      or(
        eq(transactions.fromAccountId, filter.accountId),
        eq(transactions.toAccountId, filter.accountId),
      )!,
    )
  }
  if (filter.categoryIds?.length)
    conditions.push(inArray(transactions.categoryId, filter.categoryIds))
  if (filter.type) conditions.push(eq(transactions.type, filter.type))
  if (filter.month) {
    conditions.push(
      sql`strftime('%Y-%m', ${transactions.date}) = ${filter.month}`,
    )
  }
  if (filter.dateFrom) conditions.push(gte(transactions.date, filter.dateFrom))
  if (filter.dateTo) conditions.push(lte(transactions.date, filter.dateTo))
  if (filter.search) {
    conditions.push(like(transactions.description, `%${filter.search}%`))
  }
  if (filter.minAmount)
    conditions.push(gte(transactions.amount, filter.minAmount))
  if (filter.maxAmount)
    conditions.push(lte(transactions.amount, filter.maxAmount))

  return from
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(transactions.date), desc(transactions.id))
    .limit(filter.limit)
    .offset(filter.offset)
    .all()
}

export const getTransactionById = (db: Db, id: number) =>
  db
    .select(txColumns)
    .from(transactions)
    .leftJoin(categories, eq(categories.id, transactions.categoryId))
    .leftJoin(
      sql`${accounts} AS fa`,
      sql`fa.id = ${transactions.fromAccountId}`,
    )
    .leftJoin(sql`${accounts} AS ta`, sql`ta.id = ${transactions.toAccountId}`)
    .where(eq(transactions.id, id))
    .get()

// Raw row — needed by the transaction service for balance reversal
export const getRawTransaction = (db: Db, id: number) =>
  db.select().from(transactions).where(eq(transactions.id, id)).get()

// ─────────────────────────────────────────────────────────────────────────────
// Analytics
// ─────────────────────────────────────────────────────────────────────────────

export const getMonthlySummaries = (
  db: Db,
  months = 12,
  accountId?: number,
): MonthlySummary[] => {
  const accountFilter = accountId
    ? sql`AND (${transactions.fromAccountId} = ${accountId} OR ${transactions.toAccountId} = ${accountId})`
    : sql``

  const rows = db.all<{
    month: string
    income: number
    expense: number
    net: number
  }>(
    sql`
      SELECT
        strftime('%Y-%m', date)                                          AS month,
        SUM(CASE WHEN type = 'income'  THEN amount ELSE 0 END)          AS income,
        SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END)          AS expense,
        SUM(CASE WHEN type = 'income'  THEN  amount
                 WHEN type = 'expense' THEN -amount ELSE 0 END)         AS net
      FROM ${transactions}
      WHERE date >= date('now', ${`-${months} months`}) ${accountFilter}
      GROUP BY month
      ORDER BY month DESC
    `,
  )

  return rows.map((r) => monthlySummarySchema.parse(r))
}

export const getCategorySpend = (
  db: Db,
  month: string,
  accountId?: number,
): CategorySpend[] => {
  const accountFilter = accountId
    ? sql`AND ${transactions.fromAccountId} = ${accountId}`
    : sql``

  const rows = db.all<{
    categoryId: number
    categoryName: string
    categoryIcon: string
    categoryColor: string
    total: number
    count: number
  }>(
    sql`
      SELECT
        c.id    AS categoryId,
        c.name  AS categoryName,
        c.icon  AS categoryIcon,
        c.color AS categoryColor,
        SUM(t.amount) AS total,
        COUNT(*)      AS count
      FROM ${transactions} t
      JOIN ${categories} c ON c.id = t.category_id
      WHERE strftime('%Y-%m', t.date) = ${month}
        AND t.type = 'expense'
        ${accountFilter}
      GROUP BY c.id
      ORDER BY total DESC
    `,
  )

  const grandTotal = rows.reduce((s, r) => s + r.total, 0) || 1

  return rows.map((r) =>
    categorySpendSchema.parse({ ...r, pct: (r.total / grandTotal) * 100 }),
  )
}

export const getTopMerchants = (
  db: Db,
  month: string,
  limit = 10,
): Array<{ description: string; total: number; count: number }> =>
  db.all(
    sql`
      SELECT description, SUM(amount) AS total, COUNT(*) AS count
      FROM ${transactions}
      WHERE strftime('%Y-%m', date) = ${month} AND type = 'expense'
      GROUP BY description
      ORDER BY total DESC
      LIMIT ${limit}
    `,
  )

// ─────────────────────────────────────────────────────────────────────────────
// Analytics  (summary + time-series + category breakdown for a filter set)
// ─────────────────────────────────────────────────────────────────────────────

export interface AnalyticsSummary {
  income: number
  expense: number
  net: number
  txCount: number
}

export interface TimeSeriesPoint {
  period: string
  income: number
  expense: number
}

export interface CategoryBreakdown {
  categoryId: number
  categoryName: string
  categoryIcon: string
  categoryColor: string
  total: number
  pct: number
}

const buildAnalyticsWhere = (f: AnalyticsFilter) => {
  const parts: ReturnType<typeof sql>[] = []
  if (f.accountId)
    parts.push(sql`(${transactions.fromAccountId} = ${f.accountId} OR ${transactions.toAccountId} = ${f.accountId})`)
  if (f.categoryIds?.length)
    parts.push(sql`${transactions.categoryId} IN (${sql.join(f.categoryIds.map((id) => sql`${id}`), sql`, `)})`)
  if (f.dateFrom) parts.push(sql`${transactions.date} >= ${f.dateFrom}`)
  if (f.dateTo) parts.push(sql`${transactions.date} <= ${f.dateTo}`)
  return parts.length
    ? sql`WHERE ${sql.join(parts, sql` AND `)}`
    : sql``
}

export const getAnalyticsSummary = (db: Db, f: AnalyticsFilter): AnalyticsSummary => {
  const where = buildAnalyticsWhere(f)
  const rows = db.all<{ income: number; expense: number; count: number }>(sql`
    SELECT
      COALESCE(SUM(CASE WHEN type = 'income'  THEN amount ELSE 0 END), 0) AS income,
      COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS expense,
      COUNT(*) AS count
    FROM ${transactions}
    ${where}
  `)
  const r = rows[0] ?? { income: 0, expense: 0, count: 0 }
  return { income: r.income, expense: r.expense, net: r.income - r.expense, txCount: r.count }
}

export const getAnalyticsTimeSeries = (db: Db, f: AnalyticsFilter): TimeSeriesPoint[] => {
  const days =
    f.dateFrom && f.dateTo
      ? Math.round((Date.parse(f.dateTo) - Date.parse(f.dateFrom)) / 86_400_000)
      : 30
  const fmt = days <= 31 ? '%Y-%m-%d' : days <= 180 ? '%Y-%W' : '%Y-%m'
  const where = buildAnalyticsWhere(f)
  return db.all<TimeSeriesPoint>(sql`
    SELECT
      strftime(${fmt}, date)                                          AS period,
      COALESCE(SUM(CASE WHEN type = 'income'  THEN amount ELSE 0 END), 0) AS income,
      COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS expense
    FROM ${transactions}
    ${where}
    GROUP BY period
    ORDER BY period ASC
  `)
}

export const getAnalyticsCategoryBreakdown = (db: Db, f: AnalyticsFilter): CategoryBreakdown[] => {
  // category filter applies to which categories to include, not restrict to
  const parts: ReturnType<typeof sql>[] = [sql`t.type = 'expense'`]
  if (f.accountId)
    parts.push(sql`(t.from_account_id = ${f.accountId} OR t.to_account_id = ${f.accountId})`)
  if (f.categoryIds?.length)
    parts.push(sql`t.category_id IN (${sql.join(f.categoryIds.map((id) => sql`${id}`), sql`, `)})`)
  if (f.dateFrom) parts.push(sql`t.date >= ${f.dateFrom}`)
  if (f.dateTo) parts.push(sql`t.date <= ${f.dateTo}`)
  const where = sql`WHERE ${sql.join(parts, sql` AND `)}`

  const rows = db.all<Omit<CategoryBreakdown, 'pct'>>(sql`
    SELECT
      c.id    AS categoryId,
      c.name  AS categoryName,
      c.icon  AS categoryIcon,
      c.color AS categoryColor,
      SUM(t.amount) AS total
    FROM ${transactions} t
    JOIN ${categories} c ON c.id = t.category_id
    ${where}
    GROUP BY c.id
    ORDER BY total DESC
    LIMIT 10
  `)
  const grand = rows.reduce((s, r) => s + r.total, 0) || 1
  return rows.map((r) => ({ ...r, pct: Math.round((r.total / grand) * 100) }))
}

export interface MonthlyBreakdownRow {
  month: string
  income: number
  expense: number
  net: number
}

export const getMonthlyBreakdown = (
  db: Db,
  f: Pick<AnalyticsFilter, 'accountId' | 'categoryIds'>,
  months = 12,
): MonthlyBreakdownRow[] => {
  const parts: ReturnType<typeof sql>[] = [
    sql`${transactions.date} >= date('now', ${`-${months} months`})`,
  ]
  if (f.accountId)
    parts.push(sql`(${transactions.fromAccountId} = ${f.accountId} OR ${transactions.toAccountId} = ${f.accountId})`)
  if (f.categoryIds?.length)
    parts.push(sql`${transactions.categoryId} IN (${sql.join(f.categoryIds.map((id) => sql`${id}`), sql`, `)})`)
  const where = sql`WHERE ${sql.join(parts, sql` AND `)}`

  return db.all<MonthlyBreakdownRow>(sql`
    SELECT
      strftime('%Y-%m', date)                                                     AS month,
      COALESCE(SUM(CASE WHEN type = 'income'  THEN amount ELSE 0 END), 0)        AS income,
      COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0)        AS expense,
      COALESCE(SUM(CASE WHEN type = 'income'  THEN  amount
                        WHEN type = 'expense' THEN -amount ELSE 0 END), 0)       AS net
    FROM ${transactions}
    ${where}
    GROUP BY month
    ORDER BY month ASC
  `)
}
