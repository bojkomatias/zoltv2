import { relations } from 'drizzle-orm/relations'
import {
  accounts,
  budgets,
  categories,
  categorizationRules,
  transactions,
  recurringLog,
} from './schema'

export const budgetsRelations = relations(budgets, ({ one }) => ({
  account: one(accounts, {
    fields: [budgets.accountId],
    references: [accounts.id],
  }),
  category: one(categories, {
    fields: [budgets.categoryId],
    references: [categories.id],
  }),
}))

export const accountsRelations = relations(accounts, ({ many }) => ({
  budgets: many(budgets),
  transactions_toAccountId: many(transactions, {
    relationName: 'transactions_toAccountId_accounts_id',
  }),
  transactions_fromAccountId: many(transactions, {
    relationName: 'transactions_fromAccountId_accounts_id',
  }),
}))

export const categoriesRelations = relations(categories, ({ one, many }) => ({
  budgets: many(budgets),
  category: one(categories, {
    fields: [categories.parentId],
    references: [categories.id],
    relationName: 'categories_parentId_categories_id',
  }),
  categories: many(categories, {
    relationName: 'categories_parentId_categories_id',
  }),
  categorizationRules: many(categorizationRules),
  transactions: many(transactions),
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

export const transactionsRelations = relations(
  transactions,
  ({ one, many }) => ({
    recurringLogs: many(recurringLog),
    category: one(categories, {
      fields: [transactions.categoryId],
      references: [categories.id],
    }),
    account_toAccountId: one(accounts, {
      fields: [transactions.toAccountId],
      references: [accounts.id],
      relationName: 'transactions_toAccountId_accounts_id',
    }),
    account_fromAccountId: one(accounts, {
      fields: [transactions.fromAccountId],
      references: [accounts.id],
      relationName: 'transactions_fromAccountId_accounts_id',
    }),
  }),
)
