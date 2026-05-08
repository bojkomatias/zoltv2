import { createServerFn } from '@tanstack/react-start'
import { categories } from '#/db/schema'
import { getDb } from '#/db'

export const getCategoriesFn = createServerFn({ method: 'GET' }).handler(() =>
  getDb().select().from(categories).orderBy(categories.name).all(),
)
