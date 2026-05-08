import {
  sqliteTable,
  AnySQLiteColumn,
  index,
  uniqueIndex,
  integer,
  text,
  real,
  foreignKey,
} from 'drizzle-orm/sqlite-core'
import { sql } from 'drizzle-orm'

export const accounts = sqliteTable(
  'accounts',
  {
    id: integer().primaryKey({ autoIncrement: true }).notNull(),
    name: text().notNull(),
    type: text().notNull(),
    currency: text().default('EUR').notNull(),
    balance: real().notNull(),
    color: text().default('#00FF88').notNull(),
    icon: text().default('💳').notNull(),
    isActive: integer('is_active').default(true).notNull(),
    notes: text(),
    createdAt: text('created_at').default("sql`(datetime('now'))`").notNull(),
  },
  (table) => [
    index('accounts_active_idx').on(table.isActive),
    index('accounts_type_idx').on(table.type),
    uniqueIndex('accounts_name_unique').on(table.name),
  ],
)

export const budgets = sqliteTable(
  'budgets',
  {
    id: integer().primaryKey({ autoIncrement: true }).notNull(),
    categoryId: integer('category_id')
      .notNull()
      .references(() => categories.id),
    accountId: integer('account_id').references(() => accounts.id),
    month: text().notNull(),
    amount: real().notNull(),
    rollover: integer().default(false).notNull(),
  },
  (table) => [
    index('budgets_month_idx').on(table.month),
    uniqueIndex('budgets_unique_idx').on(
      table.categoryId,
      table.accountId,
      table.month,
    ),
  ],
)

export const categories = sqliteTable(
  'categories',
  {
    id: integer().primaryKey({ autoIncrement: true }).notNull(),
    name: text().notNull(),
    parentId: integer('parent_id'),
    color: text().default('#AAAAAA').notNull(),
    icon: text().default('📦').notNull(),
    budgetType: text('budget_type').default('expense').notNull(),
  },
  (table) => [
    index('categories_type_idx').on(table.budgetType),
    index('categories_parent_idx').on(table.parentId),
    uniqueIndex('categories_name_unique').on(table.name),
    foreignKey(() => ({
      columns: [table.parentId],
      foreignColumns: [table.id],
      name: 'categories_parent_id_categories_id_fk',
    })),
  ],
)

export const categorizationRules = sqliteTable(
  'categorization_rules',
  {
    id: integer().primaryKey({ autoIncrement: true }).notNull(),
    pattern: text().notNull(),
    categoryId: integer('category_id')
      .notNull()
      .references(() => categories.id),
    priority: integer().default(0).notNull(),
    isRegex: integer('is_regex').default(false).notNull(),
  },
  (table) => [
    index('rules_category_idx').on(table.categoryId),
    index('rules_priority_idx').on(table.priority),
  ],
)

export const importProfiles = sqliteTable(
  'import_profiles',
  {
    id: integer().primaryKey({ autoIncrement: true }).notNull(),
    name: text().notNull(),
    colDate: text('col_date').default('date').notNull(),
    colAmount: text('col_amount').default('amount').notNull(),
    colDescription: text('col_description').default('description').notNull(),
    dateFormat: text('date_format').default('yyyy-MM-dd').notNull(),
    delimiter: text().default(',').notNull(),
    skipRows: integer('skip_rows').default(0).notNull(),
    amountNegate: integer('amount_negate').default(false).notNull(),
    colType: text('col_type'),
    typeExpenseValue: text('type_expense_value'),
  },
  (table) => [uniqueIndex('import_profiles_name_unique').on(table.name)],
)

export const recurringLog = sqliteTable(
  'recurring_log',
  {
    id: integer().primaryKey({ autoIncrement: true }).notNull(),
    transactionId: integer('transaction_id')
      .notNull()
      .references(() => transactions.id, { onDelete: 'cascade' }),
    generatedDate: text('generated_date').notNull(),
    status: text().default('pending').notNull(),
  },
  (table) => [
    index('recurring_log_date_idx').on(table.generatedDate),
    index('recurring_log_tx_idx').on(table.transactionId),
  ],
)

export const transactions = sqliteTable(
  'transactions',
  {
    id: integer().primaryKey({ autoIncrement: true }).notNull(),
    date: text().notNull(),
    amount: real().notNull(),
    description: text().notNull(),
    fromAccountId: integer('from_account_id').references(() => accounts.id),
    toAccountId: integer('to_account_id').references(() => accounts.id),
    categoryId: integer('category_id').references(() => categories.id),
    type: text().notNull(),
    isRecurring: integer('is_recurring').default(false).notNull(),
    recurringRule: text('recurring_rule'),
    tags: text().default('[]').notNull(),
    note: text(),
    importedHash: text('imported_hash'),
    createdAt: text('created_at').default("sql`(datetime('now'))`").notNull(),
  },
  (table) => [
    index('tx_date_type_idx').on(table.date, table.type),
    index('tx_category_idx').on(table.categoryId),
    index('tx_to_idx').on(table.toAccountId),
    index('tx_from_idx').on(table.fromAccountId),
    index('tx_type_idx').on(table.type),
    index('tx_date_idx').on(table.date),
    uniqueIndex('transactions_imported_hash_unique').on(table.importedHash),
  ],
)
