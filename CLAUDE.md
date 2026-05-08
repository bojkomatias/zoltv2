# CLAUDE.md

## Stack

- **Runtime**: TanStack Start (Vite + Nitro SSR)
- **Router**: TanStack Router — file-based, `src/routes/`
- **Data**: TanStack Query via `@tanstack/react-router-ssr-query`
- **Server**: TanStack Start server functions (`createServerFn`)
- **DB**: Drizzle ORM + better-sqlite3, schema in `src/db/schema.ts`
- **UI**: shadcn/ui components + Tailwind v4
- **Lang**: TypeScript strict

## Rules

### Do only what asked

No extra refactors, no new abstractions, no cleanup beyond task scope. Three similar lines beats premature helper.

### SOLID

- **S** — one reason to change per file/function
- **O** — extend via new files, not mutating existing logic
- **L** — subtypes honor parent contracts
- **I** — small focused interfaces, no fat props bags
- **D** — depend on abstractions; inject db/config, don't import globals mid-component

### Tools — use them

Read before editing. Parallel tool calls when independent. Never `cat`/`echo` when Read/Write exist.

### Comments

Write none by default. One line only when WHY is non-obvious.

### No defensive code

No error handling for impossible paths. Validate only at system boundaries (user input, external API). Trust framework guarantees.

## File Conventions

```
src/
  routes/         # TanStack Router file-based routes
  db/
    schema.ts     # Drizzle table definitions
    index.ts      # db singleton (drizzle + better-sqlite3)
  lib/
    utils.ts      # cn() and shared utils
  components/     # shadcn/ui + custom UI (no business logic)
```

## Patterns

### Server function

```ts
import { createServerFn } from '@tanstack/react-start'
import { db } from '#/db'

export const getTodos = createServerFn().handler(async () => {
  return db.query.todos.findMany()
})
```

### Route with loader

```ts
export const Route = createFileRoute('/todos')({
  loader: () => getTodos(),
  component: TodosPage,
})
```

### DB schema

```ts
import { sqliteTable, integer, text } from 'drizzle-orm/sqlite-core'
import { sql } from 'drizzle-orm'

export const things = sqliteTable('things', {
  id: integer({ mode: 'number' }).primaryKey({ autoIncrement: true }),
  name: text().notNull(),
  createdAt: integer('created_at', { mode: 'timestamp' }).default(
    sql`(unixepoch())`,
  ),
})
```

After schema change: `npm run db:generate && npm run db:migrate`

### shadcn/ui

Use existing components from `src/components/ui/`. Add new via `npx shadcn add <component>`. Don't hand-roll what shadcn provides.

## Commands

```bash
npm run dev          # dev server :3000
npm run build        # production build
npm run lint         # eslint
npm run format       # prettier + eslint fix
npm run db:generate  # drizzle-kit generate migrations
npm run db:migrate   # apply migrations
npm run db:push      # push schema (dev shortcut)
npm run db:studio    # drizzle studio UI
```

## What NOT to do

- Don't add features beyond task scope
- Don't mock db in tests — use real sqlite
- Don't write API routes when server functions suffice
- Don't import db in client components — server fn boundary enforces this
- Don't add backwards-compat shims for removed code
