import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { mkdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import * as schema from './schema.ts'

// ─────────────────────────────────────────────────────────────────────────────
// Path resolution  (XDG-compliant; override with $BUDGETUI_DB for CI/testing)
// ─────────────────────────────────────────────────────────────────────────────

const getConfigDir = (): string => {
  const xdg = process.env.XDG_CONFIG_HOME
  return join(xdg ?? join(homedir(), '.config'), 'budgetui')
}

export const getDbPath = (): string =>
  process.env.BUDGETUI_DB ?? join(getConfigDir(), 'db.sqlite')

// ─────────────────────────────────────────────────────────────────────────────
// Connection factory
// ─────────────────────────────────────────────────────────────────────────────

export type Db = ReturnType<typeof createDb>
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

export const createDb = (dbPath = getDbPath()) => {
  const dir = join(dbPath, '..')
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })

  const sqlite = new Database(dbPath)

  // Tune for single-writer, multi-reader; safe on power loss with NORMAL sync
  sqlite.exec('PRAGMA journal_mode  = WAL;')
  sqlite.exec('PRAGMA foreign_keys  = ON;')
  sqlite.exec('PRAGMA synchronous   = NORMAL;')
  sqlite.exec('PRAGMA busy_timeout  = 5000;')
  sqlite.exec('PRAGMA cache_size    = -32000;') // 32 MB page cache

  return drizzle(sqlite, { schema })
}

// ─────────────────────────────────────────────────────────────────────────────
// Process-level singleton  (lazy, safe to import anywhere)
// ─────────────────────────────────────────────────────────────────────────────

let _db: Db | undefined

export const getDb = (): Db => {
  _db ??= createDb()
  return _db
}
