import { eq, desc, sql } from 'drizzle-orm'
import { categorizationRules, categories, transactions } from '../db/schema.ts'
import type { Db } from '../db/index.ts'
import { insertRuleSchema } from '../models/schemas.ts'
import type { InsertRule } from '../models/schemas.ts'

// ─────────────────────────────────────────────────────────────────────────────
// Core: walk rules ordered by priority, return first matching categoryId
// ─────────────────────────────────────────────────────────────────────────────

export const autoCategorize = (db: Db, description: string): number | null => {
  const rules = db
    .select()
    .from(categorizationRules)
    .orderBy(desc(categorizationRules.priority))
    .all()

  const lower = description.toLowerCase()

  for (const rule of rules) {
    const hit = rule.isRegex
      ? safeRegex(rule.pattern, description)
      : lower.includes(rule.pattern.toLowerCase())

    if (hit) return rule.categoryId
  }

  return getUncategorizedId(db)
}

const getUncategorizedId = (db: Db): number | null =>
  db
    .select({ id: categories.id })
    .from(categories)
    .where(eq(categories.name, 'Uncategorized'))
    .get()?.id ?? null

const safeRegex = (pattern: string, input: string): boolean => {
  try {
    return new RegExp(pattern, 'i').test(input)
  } catch {
    return false
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Rule management
// ─────────────────────────────────────────────────────────────────────────────

export const addRule = (db: Db, input: InsertRule) => {
  const data = insertRuleSchema.parse(input)
  return db.insert(categorizationRules).values(data).returning().get()
}

export const getAllRules = (db: Db) =>
  db
    .select({
      id: categorizationRules.id,
      pattern: categorizationRules.pattern,
      categoryId: categorizationRules.categoryId,
      priority: categorizationRules.priority,
      isRegex: categorizationRules.isRegex,
      categoryName: categories.name,
      categoryIcon: categories.icon,
    })
    .from(categorizationRules)
    .leftJoin(categories, eq(categories.id, categorizationRules.categoryId))
    .orderBy(desc(categorizationRules.priority))
    .all()

export const deleteRule = (db: Db, id: number) =>
  db
    .delete(categorizationRules)
    .where(eq(categorizationRules.id, id))
    .returning()
    .get()

export const bulkRecategorize = (db: Db): number => {
  // Re-run auto-categorization on all uncategorized transactions
  const uncatId = getUncategorizedId(db)

  const rows = db
    .select({ id: transactions.id, description: transactions.description })
    .from(transactions)
    .where(uncatId ? eq(transactions.categoryId, uncatId) : sql`1=1`)
    .all()

  let updated = 0
  for (const row of rows) {
    const catId = autoCategorize(db, row.description)
    if (catId && catId !== uncatId) {
      db.update(transactions)
        .set({ categoryId: catId })
        .where(eq(transactions.id, row.id))
        .run()
      updated++
    }
  }
  return updated
}
