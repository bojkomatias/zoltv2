import { createServerFn } from '@tanstack/react-start'
import { transactionFilterSchema, importBatchSchema, analyticsFilterSchema } from '#/models/schemas'
import {
  getTransactions,
  getAnalyticsSummary,
  getAnalyticsTimeSeries,
  getAnalyticsCategoryBreakdown,
} from '#/models/transactions'
import { checkDuplicates } from '#/services/transactions'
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
