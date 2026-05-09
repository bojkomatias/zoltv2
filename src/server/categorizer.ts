import { createServerFn } from '@tanstack/react-start'
import { insertRuleSchema } from '#/models/schemas'
import { addRule } from '#/services/categorizer'
import { getDb } from '#/db'

export const addRuleFn = createServerFn({ method: 'POST' })
  .inputValidator(insertRuleSchema)
  .handler(({ data }) => addRule(getDb(), data))
