import { createServerFn } from '@tanstack/react-start'
import {
  parseCsvContent,
  saveImportProfile,
  updateImportProfile,
  deleteImportProfile,
  getAllImportProfiles,
} from '#/services/importer'
import { insertImportProfileSchema, importBatchSchema } from '#/models/schemas'
import { z } from 'zod'
import { importTransactions } from '#/services/transactions'
import { getDb } from '#/db'

// ─────────────────────────────────────────────────────────────────────────────
// Detect CSV headers + delimiter without full parse
// ─────────────────────────────────────────────────────────────────────────────

function autoDetectDelimiter(line: string): string {
  const candidates = [',', ';', '\t', '|']
  let best = ','
  let bestCount = 0
  for (const d of candidates) {
    const count = line.split(d).length - 1
    if (count > bestCount) {
      bestCount = count
      best = d
    }
  }
  return best
}

export const detectCsvFn = createServerFn({ method: 'POST' })
  .inputValidator(z.object({ content: z.string().max(10_000_000) }))
  .handler(({ data }) => {
    const firstLine = data.content.replace(/^\uFEFF/, '').split('\n')[0] ?? ''
    const delimiter = autoDetectDelimiter(firstLine)
    const headers = firstLine
      .split(delimiter)
      .map((h) => h.trim().replace(/^["']|["']$/g, ''))
      .filter(Boolean)
    return { headers, delimiter }
  })

// ─────────────────────────────────────────────────────────────────────────────
// Preview: parse content with a given profile, return last 10 rows
// ─────────────────────────────────────────────────────────────────────────────

const previewInput = z.object({
  content: z.string().max(10_000_000),
  profile: insertImportProfileSchema,
})

export const previewCsvFn = createServerFn({ method: 'POST' })
  .inputValidator(previewInput)
  .handler(({ data }) => {
    const result = parseCsvContent(data.content, data.profile)
    return {
      preview: result.rows.slice(-10),
      allRows: result.rows,
      total: result.rows.length,
      errorCount: result.errors.length,
      errors: result.errors.slice(0, 3),
    }
  })

// ─────────────────────────────────────────────────────────────────────────────
// Import profile CRUD
// ─────────────────────────────────────────────────────────────────────────────

export const getImportProfilesFn = createServerFn().handler(() =>
  getAllImportProfiles(getDb()),
)

export const saveImportProfileFn = createServerFn({ method: 'POST' })
  .inputValidator(insertImportProfileSchema)
  .handler(({ data }) => saveImportProfile(getDb(), data))

export const updateImportProfileFn = createServerFn({ method: 'POST' })
  .inputValidator(
    z.object({
      id: z.number().int().positive(),
      profile: insertImportProfileSchema,
    }),
  )
  .handler(({ data }) => updateImportProfile(getDb(), data.id, data.profile))

export const deleteImportProfileFn = createServerFn({ method: 'POST' })
  .inputValidator(z.object({ id: z.number().int().positive() }))
  .handler(({ data }) => deleteImportProfile(getDb(), data.id))

// ─────────────────────────────────────────────────────────────────────────────
// Commit import: persist all parsed rows into transactions
// ─────────────────────────────────────────────────────────────────────────────

export const commitImportFn = createServerFn({ method: 'POST' })
  .inputValidator(importBatchSchema)
  .handler(({ data }) => importTransactions(getDb(), data))
