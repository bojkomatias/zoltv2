import { createServerFn } from '@tanstack/react-start'
import { transactionFilterSchema, importBatchSchema } from '#/models/schemas'
import { getTransactions } from '#/models/transactions'
import { checkDuplicates } from '#/services/transactions'
import { getDb } from '#/db'

export const getTransactionsFn = createServerFn({ method: 'POST' })
  .inputValidator(transactionFilterSchema)
  .handler(({ data }) => getTransactions(getDb(), data))

export const checkDuplicatesFn = createServerFn({ method: 'POST' })
  .inputValidator(importBatchSchema)
  .handler(({ data }) => checkDuplicates(getDb(), data.rows, data.accountId))
