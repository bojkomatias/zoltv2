import { readFileSync } from 'node:fs'
import { eq } from 'drizzle-orm'
import { importProfiles } from '../db/schema.ts'
import type { Db } from '../db/index.ts'
import {
  insertImportProfileSchema,
  importRowSchema,
} from '../models/schemas.ts'
import type { InsertImportProfile, ImportRow } from '../models/schemas.ts'
import { importTransactions } from './transactions.ts'
import type { ImportResult } from './transactions.ts'

// ─────────────────────────────────────────────────────────────────────────────
// CSV field splitter — handles quoted fields containing the delimiter
// ─────────────────────────────────────────────────────────────────────────────

const splitCsvLine = (line: string, delimiter: string): string[] => {
  const fields: string[] = []
  let current = ''
  let inQuotes = false

  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    const next = line[i + 1]

    if (!ch) continue

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        current += '"'
        i++
      } else if (ch === '"') {
        inQuotes = false
      } else {
        current += ch
      }
    } else {
      if (ch === '"') {
        inQuotes = true
      } else if (ch === delimiter) {
        fields.push(current.trim())
        current = ''
      } else {
        current += ch
      }
    }
  }

  fields.push(current.trim())
  return fields
}

// ─────────────────────────────────────────────────────────────────────────────
// Date parser
// ─────────────────────────────────────────────────────────────────────────────

const pad = (s: string) => s.padStart(2, '0')

const parseDate = (raw: string, fmt: string) => {
  const s = raw
    .split(' ')[0]
    ?.trim()
    .replace(/^["']|["']$/g, '')

  switch (fmt) {
    case 'yyyy-MM-dd':
      return s
    case 'dd/MM/yyyy': {
      const [d, m, y] = s.split('/')
      return `${y}-${pad(m)}-${pad(d)}`
    }
    case 'MM/dd/yyyy': {
      const [m, d, y] = s.split('/')
      return `${y}-${pad(m)}-${pad(d)}`
    }
    case 'dd-MM-yyyy': {
      const [d, m, y] = s.split('-')
      return `${y}-${pad(m)}-${pad(d)}`
    }
    case 'dd.MM.yyyy': {
      const [d, m, y] = s.split('.')
      return `${y}-${pad(m)}-${pad(d)}`
    }
    case 'yyyyMMdd':
      return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`
  }

  const d = new Date(s)
  if (isNaN(d.getTime()))
    throw new Error(`Cannot parse date "${raw}" with format "${fmt}"`)
  return d.toISOString().split('T')[0]
}

// ─────────────────────────────────────────────────────────────────────────────
// Amount parser
// ─────────────────────────────────────────────────────────────────────────────

const parseAmount = (raw: string): number => {
  const stripped = raw.trim().replace(/[€$£¥\s]/g, '')

  const lastComma = stripped.lastIndexOf(',')
  const lastDot = stripped.lastIndexOf('.')

  let normalized: string
  if (lastComma !== -1 && lastDot !== -1) {
    if (lastDot > lastComma) {
      normalized = stripped.replace(/,/g, '')
    } else {
      normalized = stripped.replace(/\./g, '').replace(',', '.')
    }
  } else {
    normalized = stripped.replace(',', '.')
  }

  const n = parseFloat(normalized)
  if (isNaN(n)) throw new Error(`Cannot parse amount "${raw}"`)
  return Math.round(n * 1_000_000) / 1_000_000
}

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export interface ParseError {
  line: number
  raw: string
  message: string
}

export interface CsvParseResult {
  rows: ImportRow[]
  errors: ParseError[]
}

// ─────────────────────────────────────────────────────────────────────────────
// parseCsvContent — raw string → ImportRow[]  (core logic, no fs dependency)
// ─────────────────────────────────────────────────────────────────────────────

export const parseCsvContent = (
  content: string,
  profile: InsertImportProfile,
): CsvParseResult => {
  const p = insertImportProfileSchema.parse(profile)

  const lines = content
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((l) => l.trim().length > 0)

  if (lines.length <= p.skipRows) return { rows: [], errors: [] }

  const headerLine = lines[p.skipRows]
  if (!headerLine) return { rows: [], errors: [] }

  const header = splitCsvLine(headerLine, p.delimiter).map((h) =>
    h
      .replace(/^["']|["']$/g, '')
      .toLowerCase()
      .trim(),
  )

  const idxOf = (col: string): number =>
    header.indexOf(col.toLowerCase().trim())

  const dateIdx = idxOf(p.colDate)
  const amtIdx = idxOf(p.colAmount)
  const descIdx = idxOf(p.colDescription)
  const typeIdx = p.colType ? idxOf(p.colType) : -1
  const statusIdx = p.colStatus ? idxOf(p.colStatus) : -1
  const excludedTypes = p.typeExcludeValues
    ? p.typeExcludeValues
        .split(',')
        .map((s) => s.toLowerCase().trim())
        .filter(Boolean)
    : []
  const origAmtIdx = p.colOriginalAmount ? idxOf(p.colOriginalAmount) : -1
  const origCurIdx = p.colOriginalCurrency ? idxOf(p.colOriginalCurrency) : -1
  const catNameIdx = p.colCategory ? idxOf(p.colCategory) : -1

  const excludedStatuses = p.statusExcludeValues
    ? p.statusExcludeValues
        .split(',')
        .map((s) => s.toLowerCase().trim())
        .filter(Boolean)
    : []
  const includedStatuses = p.statusIncludeValues
    ? p.statusIncludeValues
        .split(',')
        .map((s) => s.toLowerCase().trim())
        .filter(Boolean)
    : []

  if (dateIdx === -1 || amtIdx === -1 || descIdx === -1) {
    throw new Error(
      `Column mapping failed.\n` +
        `  Detected headers : ${header.map((h) => `"${h}"`).join(', ')}\n` +
        `  Looking for      : date="${p.colDate}", amount="${p.colAmount}", description="${p.colDescription}"`,
    )
  }

  const rows: ImportRow[] = []
  const errors: ParseError[] = []

  for (let i = p.skipRows + 1; i < lines.length; i++) {
    const rawLine = lines[i]
    if (!rawLine) continue

    const cols = splitCsvLine(rawLine, p.delimiter)

    if (cols.length <= Math.max(dateIdx, amtIdx, descIdx)) continue

    // Status filtering
    if (statusIdx !== -1) {
      const rawStatus = cols[statusIdx]?.toLowerCase().trim() ?? ''
      if (excludedStatuses.length > 0 && excludedStatuses.includes(rawStatus))
        continue
      if (includedStatuses.length > 0 && !includedStatuses.includes(rawStatus))
        continue
    }

    const rawDate = cols[dateIdx]
    const rawAmt = cols[amtIdx]
    const rawDesc = cols[descIdx]

    if (!rawDate || !rawAmt || !rawDesc) {
      errors.push({
        line: i + 1,
        raw: rawLine,
        message: 'Missing required column value',
      })
      continue
    }

    try {
      let amount = parseAmount(rawAmt)

      if (p.colType && typeIdx !== -1) {
        const rawType = cols[typeIdx]?.toLowerCase().trim() ?? ''
        if (excludedTypes.length > 0 && excludedTypes.includes(rawType))
          continue
        const expenseVal = (p.typeExpenseValue ?? 'expense')
          .toLowerCase()
          .trim()
        amount = rawType === expenseVal ? -Math.abs(amount) : Math.abs(amount)
      } else if (p.amountNegate) {
        if (amount > 0) amount = -amount
      }
      if (amount === 0) continue

      const rawOrigAmt = origAmtIdx !== -1 ? cols[origAmtIdx] : undefined
      const rawOrigCur = origCurIdx !== -1 ? cols[origCurIdx] : undefined

      const parsed = importRowSchema.parse({
        date: parseDate(rawDate, p.dateFormat),
        amount,
        description: rawDesc,
        originalAmount: rawOrigAmt ? parseAmount(rawOrigAmt) : undefined,
        originalCurrency: rawOrigCur
          ? rawOrigCur.trim().replace(/^["']|["']$/g, '')
          : undefined,
        bankStatus:
          statusIdx !== -1
            ? (cols[statusIdx]?.trim().replace(/^["']|["']$/g, '') ?? undefined)
            : undefined,
        categoryName:
          catNameIdx !== -1
            ? cols[catNameIdx]?.trim().replace(/^["']|["']$/g, '') || undefined
            : undefined,
        rawTimestamp: rawDate.trim().replace(/^["']|["']$/g, '') || undefined,
      })

      rows.push(parsed)
    } catch (err) {
      errors.push({ line: i + 1, raw: rawLine, message: String(err) })
    }
  }

  return { rows, errors }
}

// ─────────────────────────────────────────────────────────────────────────────
// parseCsv — file path → ImportRow[]  (thin wrapper over parseCsvContent)
// ─────────────────────────────────────────────────────────────────────────────

export const parseCsv = (
  filePath: string,
  profile: InsertImportProfile,
): CsvParseResult => parseCsvContent(readFileSync(filePath, 'utf-8'), profile)

// ─────────────────────────────────────────────────────────────────────────────
// importCsv — full pipeline: parse → persist → unified result
// ─────────────────────────────────────────────────────────────────────────────

export interface CsvImportResult extends ImportResult {
  parseErrors: ParseError[]
}

export const importCsv = (
  db: Db,
  filePath: string,
  accountId: number,
  profile: InsertImportProfile,
): CsvImportResult => {
  const { rows, errors: parseErrors } = parseCsv(filePath, profile)

  if (rows.length === 0) {
    return {
      imported: 0,
      skipped: 0,
      failed: 0,
      errors: [],
      skippedRows: [],
      parseErrors,
    }
  }

  const result = importTransactions(db, { rows, accountId, forceImport: false })
  return { ...result, parseErrors }
}

// ─────────────────────────────────────────────────────────────────────────────
// Import profile CRUD
// ─────────────────────────────────────────────────────────────────────────────

export const saveImportProfile = (db: Db, input: InsertImportProfile) => {
  const data = insertImportProfileSchema.parse(input)
  return db
    .insert(importProfiles)
    .values(data)
    .onConflictDoUpdate({
      target: importProfiles.accountId,
      set: {
        colDate: data.colDate,
        colAmount: data.colAmount,
        colDescription: data.colDescription,
        dateFormat: data.dateFormat,
        delimiter: data.delimiter,
        skipRows: data.skipRows,
        amountNegate: data.amountNegate,
        colType: data.colType,
        typeExpenseValue: data.typeExpenseValue,
        typeExcludeValues: data.typeExcludeValues,
        colStatus: data.colStatus,
        statusExcludeValues: data.statusExcludeValues,
        statusIncludeValues: data.statusIncludeValues,
        colOriginalAmount: data.colOriginalAmount,
        colOriginalCurrency: data.colOriginalCurrency,
        colCategory: data.colCategory,
      },
    })
    .returning()
    .get()
}

export const updateImportProfile = (
  db: Db,
  id: number,
  input: InsertImportProfile,
) => {
  const data = insertImportProfileSchema.parse(input)
  return db
    .update(importProfiles)
    .set(data)
    .where(eq(importProfiles.id, id))
    .returning()
    .get()
}

export const getAllImportProfiles = (db: Db) =>
  db.select().from(importProfiles).orderBy(importProfiles.accountId).all()

export const getImportProfileByAccountId = (db: Db, accountId: number) =>
  db
    .select()
    .from(importProfiles)
    .where(eq(importProfiles.accountId, accountId))
    .get()

export const deleteImportProfile = (db: Db, id: number) =>
  db.delete(importProfiles).where(eq(importProfiles.id, id)).returning().get()
