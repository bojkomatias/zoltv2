import { getDb } from './index.ts'
import { categories, categorizationRules } from './schema.ts'

const DEFAULT_CATEGORIES = [
  // ── Expenses ───────────────────────────────────────────────────────────────
  {
    name: 'Housing',
    icon: '🏠',
    color: '#FF6B6B',
    budgetType: 'expense' as const,
  },
  {
    name: 'Groceries',
    icon: '🛒',
    color: '#FFD700',
    budgetType: 'expense' as const,
  },
  {
    name: 'Food & Dining',
    icon: '🍔',
    color: '#FFA500',
    budgetType: 'expense' as const,
  },
  {
    name: 'Transport',
    icon: '🚗',
    color: '#4ECDC4',
    budgetType: 'expense' as const,
  },
  {
    name: 'Health',
    icon: '💊',
    color: '#45B7D1',
    budgetType: 'expense' as const,
  },
  {
    name: 'Entertainment',
    icon: '🎮',
    color: '#96CEB4',
    budgetType: 'expense' as const,
  },
  {
    name: 'Subscriptions',
    icon: '📱',
    color: '#88D8B0',
    budgetType: 'expense' as const,
  },
  {
    name: 'Clothing',
    icon: '👗',
    color: '#FF8B94',
    budgetType: 'expense' as const,
  },
  {
    name: 'Education',
    icon: '📚',
    color: '#A8E6CF',
    budgetType: 'expense' as const,
  },
  {
    name: 'Travel',
    icon: '✈️',
    color: '#DCEDC1',
    budgetType: 'expense' as const,
  },
  {
    name: 'Utilities',
    icon: '⚡',
    color: '#FFD3B6',
    budgetType: 'expense' as const,
  },
  {
    name: 'Personal Care',
    icon: '🪥',
    color: '#E8D5FF',
    budgetType: 'expense' as const,
  },
  {
    name: 'Pets',
    icon: '🐾',
    color: '#FFE0B2',
    budgetType: 'expense' as const,
  },
  {
    name: 'Gifts',
    icon: '🎁',
    color: '#F8BBD9',
    budgetType: 'expense' as const,
  },
  {
    name: 'Uncategorized',
    icon: '❓',
    color: '#555555',
    budgetType: 'expense' as const,
  },
  // ── Income ─────────────────────────────────────────────────────────────────
  {
    name: 'Salary',
    icon: '💼',
    color: '#00FF88',
    budgetType: 'income' as const,
  },
  {
    name: 'Freelance',
    icon: '💻',
    color: '#00D4FF',
    budgetType: 'income' as const,
  },
  {
    name: 'Investment',
    icon: '📈',
    color: '#B8F5D0',
    budgetType: 'income' as const,
  },
  {
    name: 'Other Income',
    icon: '💰',
    color: '#E8F5E9',
    budgetType: 'income' as const,
  },
  // ── Transfers ──────────────────────────────────────────────────────────────
  {
    name: 'Transfer',
    icon: '🔄',
    color: '#AAAAAA',
    budgetType: 'transfer' as const,
  },
] satisfies Array<typeof categories.$inferInsert>

// pattern → category name (all lowercase; matched case-insensitively)
const DEFAULT_RULES: Array<{
  pattern: string
  category: string
  isRegex?: boolean
}> = [
  // Streaming & subscriptions
  { pattern: 'netflix', category: 'Subscriptions' },
  { pattern: 'spotify', category: 'Subscriptions' },
  { pattern: 'hbo', category: 'Subscriptions' },
  { pattern: 'disney+', category: 'Subscriptions' },
  { pattern: 'apple.com', category: 'Subscriptions' },
  { pattern: 'amazon prime', category: 'Subscriptions' },
  // Groceries (ES + generic)
  { pattern: 'mercadona', category: 'Groceries' },
  { pattern: 'carrefour', category: 'Groceries' },
  { pattern: 'lidl', category: 'Groceries' },
  { pattern: 'aldi', category: 'Groceries' },
  { pattern: 'dia ', category: 'Groceries' },
  // Dining
  { pattern: 'uber eats', category: 'Food & Dining' },
  { pattern: 'glovo', category: 'Food & Dining' },
  { pattern: 'just eat', category: 'Food & Dining' },
  // Transport
  { pattern: 'repsol', category: 'Transport' },
  { pattern: 'cepsa', category: 'Transport' },
  { pattern: 'uber', category: 'Transport' },
  { pattern: 'bolt', category: 'Transport' },
  { pattern: 'renfe', category: 'Transport' },
  { pattern: 'cabify', category: 'Transport' },
  // Health
  { pattern: 'farmacia', category: 'Health' },
  { pattern: 'pharmacy', category: 'Health' },
  { pattern: 'dentist', category: 'Health' },
  // Utilities
  { pattern: 'endesa', category: 'Utilities' },
  { pattern: 'iberdrola', category: 'Utilities' },
  { pattern: 'naturgy', category: 'Utilities' },
  { pattern: 'telefonica', category: 'Utilities' },
  { pattern: 'vodafone', category: 'Utilities' },
  // Income
  { pattern: 'nomina', category: 'Salary' },
  { pattern: 'salary', category: 'Salary' },
  { pattern: 'payroll', category: 'Salary' },
  { pattern: 'dividendo', category: 'Investment' },
  // Regex examples
  { pattern: '^transferencia', category: 'Transfer', isRegex: true },
  { pattern: '^traspaso', category: 'Transfer', isRegex: true },
]

export const seed = async () => {
  const db = getDb()

  const existing = await db.select().from(categories)
  if (existing.length > 0) {
    console.log('  ↷  Seed already applied, skipping.')
    return
  }

  // Insert categories
  const inserted = await db
    .insert(categories)
    .values(DEFAULT_CATEGORIES)
    .onConflictDoNothing()
    .returning({ id: categories.id, name: categories.name })

  const catMap = new Map(inserted.map((c) => [c.name, c.id]))

  // Insert rules
  const rules = DEFAULT_RULES.flatMap(({ pattern, category, isRegex }) => {
    const categoryId = catMap.get(category)
    if (!categoryId) return []
    return [{ pattern, categoryId, isRegex: isRegex ?? false, priority: 0 }]
  })

  if (rules.length > 0) {
    await db.insert(categorizationRules).values(rules).onConflictDoNothing()
  }

  console.log(
    `  ✓  Seeded ${inserted.length} categories, ${rules.length} rules.`,
  )
}

// Allow direct execution: bun src/db/seed.ts
if (import.meta.main) await seed()
