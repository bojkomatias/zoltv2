import { createServerFn } from '@tanstack/react-start'
import { getDb } from '#/db'
import { createAccount, getAllAccounts } from '#/models/accounts'
import { insertAccountSchema } from '#/models/schemas'

export const createAccountFn = createServerFn({ method: 'POST' })
  .inputValidator(insertAccountSchema)
  .handler(({ data }) => {
    try {
      return createAccount(getDb(), data)
    } catch (err) {
      if (
        err instanceof Error &&
        err.message.includes('UNIQUE constraint failed: accounts.name')
      ) {
        throw new Error(`Account named "${data.name}" already exists`)
      }
      throw err
    }
  })

export const getAccountsFn = createServerFn().handler(() =>
  getAllAccounts(getDb()),
)
