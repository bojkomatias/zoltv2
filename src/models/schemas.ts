import { z } from 'zod'
import {
  ACCOUNT_TYPES,
  TRANSACTION_TYPES,
  BUDGET_TYPES,
  RECURRING_STATUS,
} from '../db/schema.ts'

// ─────────────────────────────────────────────────────────────────────────────
// Primitives & reusable refinements
// ─────────────────────────────────────────────────────────────────────────────

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Must be YYYY-MM-DD')
  .refine((s) => !isNaN(Date.parse(s)), 'Must be a valid date')

const yearMonth = z
  .string()
  .regex(/^\d{4}-\d{2}$/, 'Must be YYYY-MM')
  .refine((s) => {
    const [yStr, mStr] = s.split('-')
    const y = Number(yStr)
    const m = Number(mStr)
    return m >= 1 && m <= 12 && y >= 2000
  }, 'Must be a valid YYYY-MM')

const positiveAmount = z
  .number()
  .positive('Amount must be greater than 0')
  .multipleOf(0.01, 'Max 2 decimal places')

const hexColor = z
  .string()
  .regex(/^#[0-9A-Fa-f]{6}$/, 'Must be a valid hex color (#RRGGBB)')

const currency = z.string().toUpperCase()

// ─────────────────────────────────────────────────────────────────────────────
// Account
// ─────────────────────────────────────────────────────────────────────────────

export const accountTypeSchema = z.enum(ACCOUNT_TYPES)

export const insertAccountSchema = z.object({
  name: z.string().min(1).max(64).trim(),
  type: accountTypeSchema,
  currency: currency.default('EUR'),
  balance: z.number().finite().multipleOf(0.01).default(0),
  color: hexColor.default('#00FF88'),
  icon: z.string().emoji('Must be a single emoji').default('💳'),
  isActive: z.boolean().default(true),
  notes: z.string().max(500).trim().nullish(),
})

export const updateAccountSchema = insertAccountSchema
  .partial()
  .omit({ isActive: true })

export const accountSchema = insertAccountSchema.extend({
  id: z.number().int().positive(),
  createdAt: z.string(),
})

// ─────────────────────────────────────────────────────────────────────────────
// Category
// ─────────────────────────────────────────────────────────────────────────────

export const budgetTypeSchema = z.enum(BUDGET_TYPES)

export const insertCategorySchema = z.object({
  name: z.string().min(1).max(64).trim(),
  parentId: z.number().int().positive().nullish(),
  color: hexColor.default('#AAAAAA'),
  icon: z.string().emoji('Must be a single emoji').default('📦'),
  budgetType: budgetTypeSchema.default('expense'),
})

export const updateCategorySchema = insertCategorySchema.partial()

export const categorySchema = insertCategorySchema.extend({
  id: z.number().int().positive(),
})

// ─────────────────────────────────────────────────────────────────────────────
// Transaction
// ─────────────────────────────────────────────────────────────────────────────

export const transactionTypeSchema = z.enum(TRANSACTION_TYPES)

const recurringRuleSchema = z.enum([
  'daily',
  'weekly',
  'biweekly',
  'monthly',
  'quarterly',
  'yearly',
])

export const insertTransactionSchema = z
  .discriminatedUnion('type', [
    // ── expense: money leaves an account ────────────────────────────────────
    z.object({
      type: z.literal('expense'),
      date: isoDate,
      amount: positiveAmount,
      description: z.string().min(1).max(255).trim(),
      fromAccountId: z.number().int().positive(),
      toAccountId: z.undefined().nullish(),
      categoryId: z.number().int().positive().nullish(),
      isRecurring: z.boolean().default(false),
      recurringRule: recurringRuleSchema.nullish(),
      tags: z.array(z.string().max(32)).max(10).default([]),
      note: z.string().max(1000).trim().nullish(),
      originalAmount: z.number().nullish(),
      originalCurrency: currency.nullish(),
      bankStatus: z.string().max(64).trim().nullish(),
    }),

    // ── income: money arrives into an account ────────────────────────────────
    z.object({
      type: z.literal('income'),
      date: isoDate,
      amount: positiveAmount,
      description: z.string().min(1).max(255).trim(),
      fromAccountId: z.undefined().nullish(),
      toAccountId: z.number().int().positive(),
      categoryId: z.number().int().positive().nullish(),
      isRecurring: z.boolean().default(false),
      recurringRule: recurringRuleSchema.nullish(),
      tags: z.array(z.string().max(32)).max(10).default([]),
      note: z.string().max(1000).trim().nullish(),
      originalAmount: z.number().nullish(),
      originalCurrency: currency.nullish(),
      bankStatus: z.string().max(64).trim().nullish(),
    }),

    // ── transfer: money moves between accounts ───────────────────────────────
    z.object({
      type: z.literal('transfer'),
      date: isoDate,
      amount: positiveAmount,
      description: z.string().min(1).max(255).trim(),
      fromAccountId: z.number().int().positive(),
      toAccountId: z.number().int().positive(),
      categoryId: z.number().int().positive().nullish(),
      isRecurring: z.boolean().default(false),
      recurringRule: recurringRuleSchema.nullish(),
      tags: z.array(z.string().max(32)).max(10).default([]),
      note: z.string().max(1000).trim().nullish(),
      originalAmount: z.number().nullish(),
      originalCurrency: currency.nullish(),
      bankStatus: z.string().max(64).trim().nullish(),
    }),
  ])
  // Cross-field: transfer accounts must differ
  .refine(
    (t) => !(t.type === 'transfer' && t.fromAccountId === t.toAccountId),
    {
      message: 'Transfer source and destination must be different accounts',
    },
  )
  // Cross-field: recurring requires a rule
  .refine((t) => !t.isRecurring || !!t.recurringRule, {
    message: 'Recurring transactions must specify a recurringRule',
  })

export const updateTransactionSchema = z.object({
  date: isoDate.nullish(),
  description: z.string().min(1).max(255).trim().nullish(),
  categoryId: z.number().int().positive().nullish(),
  note: z.string().max(1000).trim().nullish(),
  tags: z.array(z.string().max(32)).max(10).nullish(),
  // Amount / type / account changes are intentionally disallowed on update.
  // Delete + recreate is the correct flow to keep balances consistent.
})

export const transactionSchema = z.object({
  id: z.number().int().positive(),
  date: isoDate,
  amount: positiveAmount,
  description: z.string(),
  fromAccountId: z.number().int().positive().nullish(),
  toAccountId: z.number().int().positive().nullish(),
  categoryId: z.number().int().positive().nullish(),
  type: transactionTypeSchema,
  isRecurring: z.boolean(),
  recurringRule: z.string().nullish(),
  tags: z.array(z.string()),
  note: z.string().nullish(),
  importedHash: z.string().nullish(),
  originalAmount: z.number().nullish(),
  originalCurrency: z.string().nullish(),
  bankStatus: z.string().nullish(),
  createdAt: z.string(),
})

// ─────────────────────────────────────────────────────────────────────────────
// Transaction filters  (used by query builders)
// ─────────────────────────────────────────────────────────────────────────────

export const transactionFilterSchema = z
  .object({
    accountId: z.number().int().positive().nullish(),
    categoryIds: z.array(z.number().int().positive()).nullish(),
    type: transactionTypeSchema.nullish(),
    month: yearMonth.nullish(),
    dateFrom: isoDate.nullish(),
    dateTo: isoDate.nullish(),
    search: z.string().max(100).trim().nullish(),
    tags: z.array(z.string()).nullish(),
    minAmount: positiveAmount.nullish(),
    maxAmount: positiveAmount.nullish(),
    limit: z.number().int().min(1).max(1000).default(100),
    offset: z.number().int().min(0).default(0),
  })
  .refine((f) => !(f.dateFrom && f.dateTo && f.dateFrom > f.dateTo), {
    message: 'dateFrom must be before dateTo',
  })
  .refine((f) => !(f.minAmount && f.maxAmount && f.minAmount > f.maxAmount), {
    message: 'minAmount must be less than maxAmount',
  })

export const analyticsFilterSchema = z.object({
  accountId: z.number().int().positive().nullish(),
  categoryIds: z.array(z.number().int().positive()).nullish(),
  dateFrom: isoDate.nullish(),
  dateTo: isoDate.nullish(),
})

// ─────────────────────────────────────────────────────────────────────────────
// Budget
// ─────────────────────────────────────────────────────────────────────────────

export const insertBudgetSchema = z.object({
  categoryId: z.number().int().positive(),
  accountId: z.number().int().positive().nullish(), // null = global
  month: yearMonth,
  amount: positiveAmount,
  rollover: z.boolean().default(false),
})

export const updateBudgetSchema = insertBudgetSchema
  .pick({ amount: true, rollover: true })
  .partial()

export const budgetSchema = insertBudgetSchema.extend({
  id: z.number().int().positive(),
})

// ─────────────────────────────────────────────────────────────────────────────
// Categorization rule
// ─────────────────────────────────────────────────────────────────────────────

const ruleBase = z.object({
  pattern: z.string().min(1).max(200).trim(),
  categoryId: z.number().int().positive(),
  priority: z.number().int().min(-100).max(100).default(0),
  isRegex: z.boolean().default(false),
})

const checkRegex = (r: { isRegex: boolean; pattern: string }): boolean => {
  if (!r.isRegex) return true
  try {
    new RegExp(r.pattern)
    return true
  } catch {
    return false
  }
}

export const insertRuleSchema = ruleBase.refine((r) => checkRegex(r), {
  message: 'Pattern is not a valid regular expression',
  path: ['pattern'],
})

export const ruleSchema = ruleBase
  .extend({ id: z.number().int().positive() })
  .refine((r) => checkRegex(r), {
    message: 'Pattern is not a valid regular expression',
    path: ['pattern'],
  })

// ─────────────────────────────────────────────────────────────────────────────
// Import profile
// ─────────────────────────────────────────────────────────────────────────────

export const knownDateFormats = [
  'yyyy-MM-dd',
  'dd/MM/yyyy',
  'MM/dd/yyyy',
  'dd-MM-yyyy',
  'dd.MM.yyyy',
  'yyyyMMdd',
] as const

export const insertImportProfileSchema = z.object({
  accountId: z.number().int().positive(),
  colDate: z.string().min(1).max(64).trim(),
  colAmount: z.string().min(1).max(64).trim(),
  colDescription: z.string().min(1).max(64).trim(),
  colBalance: z.string().max(64).trim().nullish(),
  dateFormat: z.enum(knownDateFormats).default('yyyy-MM-dd'),
  delimiter: z.string().length(1).default(','),
  skipRows: z.number().int().min(0).max(20).default(0),
  amountNegate: z.boolean().default(false),
  colType: z.string().max(64).trim().nullish(),
  typeExpenseValue: z.string().max(64).trim().nullish(),
  typeExcludeValues: z.string().max(256).trim().nullish(), // comma-sep type values to skip
  colStatus: z.string().max(64).trim().nullish(),
  statusExcludeValues: z.string().max(256).trim().nullish(), // comma-sep values to skip entirely
  statusIncludeValues: z.string().max(256).trim().nullish(), // if set, only import matching rows
  colOriginalAmount: z.string().max(64).trim().nullish(),
  colOriginalCurrency: z.string().max(64).trim().nullish(),
  colCategory: z.string().max(64).trim().nullish(),
})

export const importProfileSchema = insertImportProfileSchema.extend({
  id: z.number().int().positive(),
})

// ─────────────────────────────────────────────────────────────────────────────
// CSV import row  (intermediate, before persistence)
// ─────────────────────────────────────────────────────────────────────────────

export const importRowSchema = z.object({
  date: isoDate,
  amount: z.number(), // may be negative; sign determines type
  description: z.string().min(1).max(255).trim(),
  originalAmount: z.number().nullish(),
  originalCurrency: z.string().toUpperCase().nullish(),
  bankStatus: z.string().max(64).trim().nullish(),
  categoryName: z.string().max(128).trim().nullish(),
  rawTimestamp: z.string().max(64).nullish(), // full raw date string for dedup hashing
})

export const importBatchSchema = z.object({
  rows: z.array(importRowSchema).min(1).max(5000),
  accountId: z.number().int().positive(),
  profileId: z.number().int().positive().nullish(),
  forceImport: z.boolean().default(false),
})

// ─────────────────────────────────────────────────────────────────────────────
// Recurring log
// ─────────────────────────────────────────────────────────────────────────────

export const recurringStatusSchema = z.enum(RECURRING_STATUS)

export const recurringLogSchema = z.object({
  id: z.number().int().positive(),
  transactionId: z.number().int().positive(),
  generatedDate: isoDate,
  status: recurringStatusSchema,
})

// ─────────────────────────────────────────────────────────────────────────────
// Analytics / query result shapes  (read-only, not inserted)
// ─────────────────────────────────────────────────────────────────────────────

export const monthlySummarySchema = z.object({
  month: yearMonth,
  income: z.number().finite(),
  expense: z.number().finite(),
  net: z.number().finite(),
})

export const categorySpendSchema = z.object({
  categoryId: z.number().int().positive(),
  categoryName: z.string(),
  categoryIcon: z.string(),
  categoryColor: hexColor,
  total: z.number().finite().nonnegative(),
  count: z.number().int().nonnegative(),
  pct: z.number().min(0).max(100).nullish(), // of total spend
})

export const budgetStatusSchema = budgetSchema.extend({
  categoryName: z.string(),
  categoryIcon: z.string(),
  categoryColor: hexColor,
  spent: z.number().finite().nonnegative(),
  remaining: z.number().finite(),
  pct: z.number().finite(), // can exceed 100 if over budget
  isOverBudget: z.boolean(),
})

export const netWorthSchema = z.object({
  total: z.number().finite(),
  byType: z.record(z.string(), z.number().finite()),
  accounts: z.array(
    z.object({
      id: z.number().int(),
      name: z.string(),
      type: accountTypeSchema,
      balance: z.number().finite(),
      currency: z.string(),
      icon: z.string(),
      color: hexColor,
    }),
  ),
})

// ─────────────────────────────────────────────────────────────────────────────
// Inferred TS types  (single source of truth — use these everywhere)
// ─────────────────────────────────────────────────────────────────────────────

export type AccountType = z.infer<typeof accountTypeSchema>
export type InsertAccount = z.infer<typeof insertAccountSchema>
export type UpdateAccount = z.infer<typeof updateAccountSchema>
export type Account = z.infer<typeof accountSchema>

export type BudgetType = z.infer<typeof budgetTypeSchema>
export type InsertCategory = z.infer<typeof insertCategorySchema>
export type UpdateCategory = z.infer<typeof updateCategorySchema>
export type Category = z.infer<typeof categorySchema>

export type AnalyticsFilter = z.infer<typeof analyticsFilterSchema>
export type TransactionType = z.infer<typeof transactionTypeSchema>
export type InsertTransaction = z.infer<typeof insertTransactionSchema>
export type UpdateTransaction = z.infer<typeof updateTransactionSchema>
export type Transaction = z.infer<typeof transactionSchema>
export type TransactionFilter = z.infer<typeof transactionFilterSchema>

export type InsertBudget = z.infer<typeof insertBudgetSchema>
export type UpdateBudget = z.infer<typeof updateBudgetSchema>
export type Budget = z.infer<typeof budgetSchema>

export type InsertRule = z.infer<typeof insertRuleSchema>
export type Rule = z.infer<typeof ruleSchema>

export type InsertImportProfile = z.infer<typeof insertImportProfileSchema>
export type ImportProfile = z.infer<typeof importProfileSchema>

export type ImportRow = z.infer<typeof importRowSchema>
export type ImportBatch = z.infer<typeof importBatchSchema>

export type MonthlySummary = z.infer<typeof monthlySummarySchema>
export type CategorySpend = z.infer<typeof categorySpendSchema>
export type BudgetStatus = z.infer<typeof budgetStatusSchema>
export type NetWorth = z.infer<typeof netWorthSchema>
