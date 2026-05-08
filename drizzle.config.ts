import { config } from 'dotenv'
import { defineConfig } from 'drizzle-kit'
import { join } from 'node:path'
import { homedir } from 'node:os'

config({ path: ['.env.local', '.env'] })

const dbPath =
  process.env.BUDGETUI_DB ??
  join(homedir(), '.config', 'budgetui', 'db.sqlite')

export default defineConfig({
  out: './drizzle',
  schema: './src/db/schema.ts',
  dialect: 'sqlite',
  dbCredentials: { url: dbPath },
})
