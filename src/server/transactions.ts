import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { transactionFilterSchema, importBatchSchema, analyticsFilterSchema } from '#/models/schemas'
import {
  getTransactions,
  getAnalyticsSummary,
  getAnalyticsTimeSeries,
  getAnalyticsCategoryBreakdown,
  getMonthlyBreakdown,
} from '#/models/transactions'
import { checkDuplicates, editTransaction } from '#/services/transactions'
import { getDb } from '#/db'

export const getTransactionsFn = createServerFn({ method: 'POST' })
  .inputValidator(transactionFilterSchema)
  .handler(({ data }) => getTransactions(getDb(), data))

export const getAnalyticsFn = createServerFn({ method: 'POST' })
  .inputValidator(analyticsFilterSchema)
  .handler(({ data }) => {
    const db = getDb()
    return {
      summary: getAnalyticsSummary(db, data),
      timeSeries: getAnalyticsTimeSeries(db, data),
      categoryBreakdown: getAnalyticsCategoryBreakdown(db, data),
    }
  })

export const checkDuplicatesFn = createServerFn({ method: 'POST' })
  .inputValidator(importBatchSchema)
  .handler(({ data }) => checkDuplicates(getDb(), data.rows, data.accountId))

export const updateTransactionCategoryFn = createServerFn({ method: 'POST' })
  .inputValidator(z.object({ id: z.number().int().positive(), categoryId: z.number().int().positive() }))
  .handler(({ data }) => editTransaction(getDb(), data.id, { categoryId: data.categoryId }))

export const getMonthlyBreakdownFn = createServerFn({ method: 'POST' })
  .inputValidator(z.object({
    accountId: z.number().int().positive().nullish(),
    categoryIds: z.array(z.number().int().positive()).nullish(),
  }))
  .handler(({ data }) => getMonthlyBreakdown(getDb(), data))
