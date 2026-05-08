import {
  sqliteTable,
  text,
  integer,
  real,
  index,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core'
import { sql, relations } from 'drizzle-orm'

// ─────────────────────────────────────────────────────────────────────────────
// Enums (as const unions — SQLite has no native enum type)
// ─────────────────────────────────────────────────────────────────────────────

export const ACCOUNT_TYPES = [
  'checking',
  'savings',
  'credit',
  'cash',
  'investment',
] as const
export const TRANSACTION_TYPES = ['expense', 'income', 'transfer'] as const
export const BUDGET_TYPES = ['expense', 'income', 'transfer'] as const
export const RECURRING_STATUS = ['pending', 'applied', 'skipped'] as const

// ─────────────────────────────────────────────────────────────────────────────
// accounts
// ─────────────────────────────────────────────────────────────────────────────

export const accounts = sqliteTable(
  'accounts',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    name: text('name').notNull().unique(),
    type: text('type', { enum: ACCOUNT_TYPES }).notNull(),
    currency: text('currency').notNull().default('EUR'),
    // Stored as cents-equivalent float; keep precision yourself
    balance: real('balance').notNull().default(0),
    color: text('color').notNull().default('#00FF88'),
    icon: text('icon').notNull().default('💳'),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
    notes: text('notes'),
    createdAt: text('created_at')
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (t) => [
    index('accounts_type_idx').on(t.type),
    index('accounts_active_idx').on(t.isActive),
  ],
)

// ─────────────────────────────────────────────────────────────────────────────
// categories  (self-referential tree for subcategories)
// ─────────────────────────────────────────────────────────────────────────────

export const categories = sqliteTable(
  'categories',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    name: text('name').notNull().unique(),
    parentId: integer('parent_id').references((): any => categories.id),
    color: text('color').notNull().default('#AAAAAA'),
    icon: text('icon').notNull().default('📦'),
    budgetType: text('budget_type', { enum: BUDGET_TYPES })
      .notNull()
      .default('expense'),
  },
  (t) => [
    index('categories_parent_idx').on(t.parentId),
    index('categories_type_idx').on(t.budgetType),
  ],
)

// ─────────────────────────────────────────────────────────────────────────────
// transactions  (double-entry)
//   expense:  from_account_id → NULL (external sink)
//   income:   NULL (external source) → to_account_id
//   transfer: from_account_id → to_account_id
// ─────────────────────────────────────────────────────────────────────────────

export const transactions = sqliteTable(
  'transactions',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    date: text('date').notNull(), // ISO "YYYY-MM-DD"
    amount: real('amount').notNull(), // always positive
    description: text('description').notNull(),
    fromAccountId: integer('from_account_id').references(() => accounts.id),
    toAccountId: integer('to_account_id').references(() => accounts.id),
    categoryId: integer('category_id').references(() => categories.id),
    type: text('type', { enum: TRANSACTION_TYPES }).notNull(),
    isRecurring: integer('is_recurring', { mode: 'boolean' })
      .notNull()
      .default(false),
    recurringRule: text('recurring_rule'), // cron-like: "monthly|weekly|…"
    tags: text('tags', { mode: 'json' })
      .$type<string[]>()
      .notNull()
      .default(sql`('[]')`),
    note: text('note'),
    importedHash: text('imported_hash').unique(), // SHA-256 for dedup
    originalAmount: real('original_amount'),
    originalCurrency: text('original_currency'),
    bankStatus: text('bank_status'), // raw status string from CSV (e.g. "cleared", "pending")
    createdAt: text('created_at')
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (t) => [
    index('tx_date_idx').on(t.date),
    index('tx_type_idx').on(t.type),
    index('tx_from_idx').on(t.fromAccountId),
    index('tx_to_idx').on(t.toAccountId),
    index('tx_category_idx').on(t.categoryId),
    index('tx_date_type_idx').on(t.date, t.type),
  ],
)

// ─────────────────────────────────────────────────────────────────────────────
// budgets  (monthly envelopes per category, optionally per account)
// ─────────────────────────────────────────────────────────────────────────────

export const budgets = sqliteTable(
  'budgets',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    categoryId: integer('category_id')
      .notNull()
      .references(() => categories.id),
    accountId: integer('account_id').references(() => accounts.id), // NULL = all accounts
    month: text('month').notNull(), // "YYYY-MM"
    amount: real('amount').notNull(),
    rollover: integer('rollover', { mode: 'boolean' }).notNull().default(false),
  },
  (t) => [
    uniqueIndex('budgets_unique_idx').on(t.categoryId, t.accountId, t.month),
    index('budgets_month_idx').on(t.month),
  ],
)

// ─────────────────────────────────────────────────────────────────────────────
// categorization_rules  (keyword / regex → category, for auto-tagging imports)
// ─────────────────────────────────────────────────────────────────────────────

export const categorizationRules = sqliteTable(
  'categorization_rules',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    pattern: text('pattern').notNull(),
    categoryId: integer('category_id')
      .notNull()
      .references(() => categories.id),
    priority: integer('priority').notNull().default(0),
    isRegex: integer('is_regex', { mode: 'boolean' }).notNull().default(false),
  },
  (t) => [
    index('rules_priority_idx').on(t.priority),
    index('rules_category_idx').on(t.categoryId),
  ],
)

// ─────────────────────────────────────────────────────────────────────────────
// import_profiles  (saved CSV column mappings, one per bank format)
// ─────────────────────────────────────────────────────────────────────────────

export const importProfiles = sqliteTable('import_profiles', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  accountId: integer('account_id')
    .notNull()
    .unique()
    .references(() => accounts.id, { onDelete: 'cascade' }),
  colDate: text('col_date').notNull().default('date'),
  colAmount: text('col_amount').notNull().default('amount'),
  colDescription: text('col_description').notNull().default('description'),
  dateFormat: text('date_format').notNull().default('yyyy-MM-dd'),
  delimiter: text('delimiter').notNull().default(','),
  skipRows: integer('skip_rows').notNull().default(0),
  amountNegate: integer('amount_negate', { mode: 'boolean' })
    .notNull()
    .default(false),
  colType: text('col_type'),
  typeExpenseValue: text('type_expense_value'),
  typeExcludeValues: text('type_exclude_values'), // comma-sep type values to skip entirely
  colStatus: text('col_status'),
  statusExcludeValues: text('status_exclude_values'), // comma-separated values to skip entirely
  statusIncludeValues: text('status_include_values'), // if set, only import rows matching these
  colOriginalAmount: text('col_original_amount'),
  colOriginalCurrency: text('col_original_currency'),
  colCategory: text('col_category'),
})

// ─────────────────────────────────────────────────────────────────────────────
// recurring_log  (audit trail of generated recurring transactions)
// ─────────────────────────────────────────────────────────────────────────────

export const recurringLog = sqliteTable(
  'recurring_log',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    transactionId: integer('transaction_id')
      .notNull()
      .references(() => transactions.id, { onDelete: 'cascade' }),
    generatedDate: text('generated_date').notNull(),
    status: text('status', { enum: RECURRING_STATUS })
      .notNull()
      .default('pending'),
  },
  (t) => [
    index('recurring_log_tx_idx').on(t.transactionId),
    index('recurring_log_date_idx').on(t.generatedDate),
  ],
)

// ─────────────────────────────────────────────────────────────────────────────
// Relations  (for Drizzle relational queries / joins)
// ─────────────────────────────────────────────────────────────────────────────

export const accountsRelations = relations(accounts, ({ many }) => ({
  outgoingTransactions: many(transactions, { relationName: 'fromAccount' }),
  incomingTransactions: many(transactions, { relationName: 'toAccount' }),
  budgets: many(budgets),
}))

export const categoriesRelations = relations(categories, ({ one, many }) => ({
  parent: one(categories, {
    fields: [categories.parentId],
    references: [categories.id],
    relationName: 'parentCategory',
  }),
  children: many(categories, { relationName: 'parentCategory' }),
  transactions: many(transactions),
  budgets: many(budgets),
  rules: many(categorizationRules),
}))

export const transactionsRelations = relations(
  transactions,
  ({ one, many }) => ({
    fromAccount: one(accounts, {
      fields: [transactions.fromAccountId],
      references: [accounts.id],
      relationName: 'fromAccount',
    }),
    toAccount: one(accounts, {
      fields: [transactions.toAccountId],
      references: [accounts.id],
      relationName: 'toAccount',
    }),
    category: one(categories, {
      fields: [transactions.categoryId],
      references: [categories.id],
    }),
    recurringLogs: many(recurringLog),
  }),
)

export const budgetsRelations = relations(budgets, ({ one }) => ({
  category: one(categories, {
    fields: [budgets.categoryId],
    references: [categories.id],
  }),
  account: one(accounts, {
    fields: [budgets.accountId],
    references: [accounts.id],
  }),
}))

export const categorizationRulesRelations = relations(
  categorizationRules,
  ({ one }) => ({
    category: one(categories, {
      fields: [categorizationRules.categoryId],
      references: [categories.id],
    }),
  }),
)

export const recurringLogRelations = relations(recurringLog, ({ one }) => ({
  transaction: one(transactions, {
    fields: [recurringLog.transactionId],
    references: [transactions.id],
  }),
}))

// ─────────────────────────────────────────────────────────────────────────────
// Convenience type exports  (inferred from table definitions)
// ─────────────────────────────────────────────────────────────────────────────

export type Account = typeof accounts.$inferSelect
export type NewAccount = typeof accounts.$inferInsert
export type Category = typeof categories.$inferSelect
export type NewCategory = typeof categories.$inferInsert
export type Transaction = typeof transactions.$inferSelect
export type NewTransaction = typeof transactions.$inferInsert
export type Budget = typeof budgets.$inferSelect
export type NewBudget = typeof budgets.$inferInsert
export type CategorizationRule = typeof categorizationRules.$inferSelect
export type NewCategorizationRule = typeof categorizationRules.$inferInsert
export type ImportProfile = typeof importProfiles.$inferSelect
export type NewImportProfile = typeof importProfiles.$inferInsert
export type RecurringLog = typeof recurringLog.$inferSelect
