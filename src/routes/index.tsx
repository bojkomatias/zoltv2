import { useState, useEffect, useRef, useCallback } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { CheckIcon } from 'lucide-react'
import { getAccountsFn } from '#/server/accounts'
import { getTransactionsFn, updateTransactionCategoryFn } from '#/server/transactions'
import { getCategoriesFn } from '#/server/categories'
import { addRuleFn } from '#/server/categorizer'
import { DateRangePicker } from '#/components/ui/date-range-picker'
import { CategoryMultiSelect } from '#/components/ui/category-multiselect'
import { AnalyticsPanel } from '#/components/analytics-panel'
import { MonthlyBreakdownPanel } from '#/components/monthly-breakdown'
import { Popover, PopoverContent, PopoverTrigger } from '#/components/ui/popover'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '#/components/ui/command'
import { cn } from '#/lib/utils'

const PAGE_SIZE = 50

const today = () => new Date().toISOString().slice(0, 10)
const monthStart = () => new Date().toISOString().slice(0, 7) + '-01'

export const Route = createFileRoute('/')({
  loader: async () => {
    const [accounts, categories] = await Promise.all([getAccountsFn(), getCategoriesFn()])
    return { accounts, categories }
  },
  component: Dashboard,
})

type Account = Awaited<ReturnType<typeof getAccountsFn>>[number]
type Category = Awaited<ReturnType<typeof getCategoriesFn>>[number]
type Tx = Awaited<ReturnType<typeof getTransactionsFn>>[number]

function Dashboard() {
  const { accounts, categories } = Route.useLoaderData()
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [dateFrom, setDateFrom] = useState(monthStart)
  const [dateTo, setDateTo] = useState(today)
  const [categoryIds, setCategoryIds] = useState<number[]>([])

  const totalNet = accounts.reduce(
    (sum, a) => sum + (a.type === 'credit' ? -a.balance : a.balance),
    0,
  )

  return (
    <div className="flex h-dvh pb-9 font-mono">
      {/* ── accounts sidebar ── */}
      <div className="flex w-96 shrink-0 flex-col overflow-y-auto border-r border-[#1a1a1a] px-4 py-12">
        <div className="mb-6 flex items-baseline justify-between">
          <div>
            <p className="mb-1 text-xs tracking-widest text-emerald-500/70">DASHBOARD</p>
            <h1 className="text-xl font-bold text-[#d4d4d4]">Accounts</h1>
          </div>
          <Link
            to="/create"
            className="text-xs text-[#555] no-underline transition-colors hover:text-emerald-400"
          >
            <kbd className="mr-1 inline-flex h-4 min-w-4 items-center justify-center rounded border border-[#2a2a2a] bg-[#141414] px-1 text-[10px] text-[#888]">
              C
            </kbd>
            new
          </Link>
        </div>

        {accounts.length === 0 ? (
          <p className="text-xs text-[#444]">no accounts yet</p>
        ) : (
          <div className="space-y-px">
            {/* all-accounts row */}
            <button
              onClick={() => setSelectedId(null)}
              className={`flex w-full items-center gap-3 border px-3 py-2.5 text-left transition-colors ${
                selectedId === null
                  ? 'border-[#2a2a2a] bg-[#0d0d0d]'
                  : 'border-transparent hover:border-[#1e1e1e] hover:bg-[#0a0a0a]'
              }`}
            >
              <span className="text-base leading-none">🏦</span>
              <div className="min-w-0 flex-1">
                <p className={`truncate text-xs ${selectedId === null ? 'text-emerald-400' : 'text-[#d4d4d4]'}`}>
                  All accounts
                </p>
                <p className="text-[10px] text-[#555]">{accounts.length} account{accounts.length !== 1 ? 's' : ''}</p>
              </div>
              <p
                className="shrink-0 text-xs tabular-nums"
                style={{ color: totalNet < 0 ? '#f87171' : '#34d399' }}
              >
                {totalNet < 0 ? '-' : ''}
                {Math.abs(totalNet).toLocaleString('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
            </button>

            <div className="my-1 border-t border-[#1a1a1a]" />

            {accounts.map((acc) => (
              <AccountRow
                key={acc.id}
                acc={acc}
                selected={selectedId === acc.id}
                onClick={() => setSelectedId(acc.id)}
              />
            ))}
          </div>
        )}
      </div>

      {/* ── transactions panel ── */}
      <div className="flex-1 overflow-hidden">
        <TransactionPanel
          key={`${selectedId ?? 'all'}-${dateFrom}-${dateTo}-${categoryIds.join(',')}`}
          accountId={selectedId}
          account={selectedId !== null ? accounts.find((a) => a.id === selectedId) ?? null : null}
          accounts={accounts}
          categories={categories}
          categoryIds={categoryIds}
          dateFrom={dateFrom}
          dateTo={dateTo}
          onDateFromChange={setDateFrom}
          onDateToChange={setDateTo}
          onCategoryIdsChange={setCategoryIds}
        />
      </div>
    </div>
  )
}

// ── account row ───────────────────────────────────────────────────────────────

function AccountRow({ acc, selected, onClick }: { acc: Account; selected: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`flex w-full items-center gap-3 border px-3 py-2.5 text-left transition-colors ${
        selected
          ? 'border-[#2a2a2a] bg-[#0d0d0d]'
          : 'border-transparent hover:border-[#1e1e1e] hover:bg-[#0a0a0a]'
      }`}
    >
      <span className="text-base leading-none">{acc.icon}</span>
      <div className="min-w-0 flex-1">
        <p className={`truncate text-xs ${selected ? 'text-emerald-400' : 'text-[#d4d4d4]'}`}>{acc.name}</p>
        <p className="text-[10px] text-[#555]">{acc.type}</p>
      </div>
      <p
        className="shrink-0 text-xs tabular-nums"
        style={{ color: acc.balance < 0 ? '#f87171' : '#34d399' }}
      >
        {acc.balance < 0 ? '-' : ''}
        {Math.abs(acc.balance).toLocaleString('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
      </p>
    </button>
  )
}

// ── transaction panel ─────────────────────────────────────────────────────────

function TransactionPanel({
  accountId,
  account,
  accounts,
  categories,
  categoryIds,
  dateFrom,
  dateTo,
  onDateFromChange,
  onDateToChange,
  onCategoryIdsChange,
}: {
  accountId: number | null
  account: Account | null
  accounts: Account[]
  categories: Category[]
  categoryIds: number[]
  dateFrom: string
  dateTo: string
  onDateFromChange: (d: string) => void
  onDateToChange: (d: string) => void
  onCategoryIdsChange: (ids: number[]) => void
}) {
  const [rows, setRows] = useState<Tx[]>([])
  const [offset, setOffset] = useState(0)
  const [hasMore, setHasMore] = useState(true)
  const [loading, setLoading] = useState(false)
  const sentinelRef = useRef<HTMLDivElement>(null)

  const handleCategoryChange = useCallback((txId: number, cat: Category) => {
    setRows((prev) =>
      prev.map((r) =>
        r.id === txId
          ? { ...r, categoryId: cat.id, categoryName: cat.name, categoryIcon: cat.icon, categoryColor: cat.color }
          : r,
      ),
    )
  }, [])

  const loadMore = useCallback(async () => {
    if (loading || !hasMore) return
    setLoading(true)
    try {
      const page = await getTransactionsFn({
        data: {
          accountId: accountId ?? undefined,
          categoryIds: categoryIds.length > 0 ? categoryIds : undefined,
          dateFrom,
          dateTo,
          limit: PAGE_SIZE,
          offset,
        },
      })
      setRows((prev) => [...prev, ...page])
      setOffset((o) => o + page.length)
      if (page.length < PAGE_SIZE) setHasMore(false)
    } finally {
      setLoading(false)
    }
  }, [accountId, categoryIds, dateFrom, dateTo, offset, loading, hasMore])

  useEffect(() => {
    const el = sentinelRef.current
    if (!el) return
    const obs = new IntersectionObserver(
      (entries) => { if (entries[0]?.isIntersecting) loadMore() },
      { threshold: 0.1 },
    )
    obs.observe(el)
    return () => obs.disconnect()
  }, [loadMore])

  const loadMoreRef = useRef(loadMore)
  loadMoreRef.current = loadMore
  useEffect(() => { loadMoreRef.current() }, [])

  const title = account ? `${account.icon} ${account.name}` : 'All accounts'

  return (
    <div className="flex h-full flex-col">
      {/* ── header ── */}
      <div className="shrink-0 border-b border-[#1a1a1a] px-6 py-5">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="mb-1 text-xs tracking-widest text-emerald-500/70">TRANSACTIONS</p>
            <h2 className="text-xl font-bold text-[#d4d4d4]">{title}</h2>
          </div>
          <div className="flex items-center gap-2">
            <CategoryMultiSelect
              categories={categories}
              selected={categoryIds}
              onChange={onCategoryIdsChange}
            />
            <DateRangePicker
              from={dateFrom}
              to={dateTo}
              onFromChange={onDateFromChange}
              onToChange={onDateToChange}
            />
          </div>
        </div>
      </div>

      {/* ── analytics ── */}
      <AnalyticsPanel
        accountId={accountId}
        categoryIds={categoryIds}
        dateFrom={dateFrom}
        dateTo={dateTo}
      />

      {/* ── rows ── */}
      <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-4">
        {rows.length === 0 && !loading ? (
          <p className="mt-6 text-xs text-[#444]">no transactions</p>
        ) : (
          <div className="space-y-px">
            {rows.map((tx) => (
              <TxRow
                key={tx.id}
                tx={tx}
                accountId={accountId}
                accounts={accounts}
                categories={categories}
                onCategoryChange={handleCategoryChange}
              />
            ))}
          </div>
        )}

        <div ref={sentinelRef} className="h-8" />

        {loading && <p className="py-4 text-center text-xs text-[#444]">loading…</p>}
        {!hasMore && rows.length > 0 && (
          <p className="py-4 text-center text-xs text-[#333]">
            {rows.length} transaction{rows.length !== 1 ? 's' : ''}
          </p>
        )}
      </div>

      {/* ── monthly breakdown ── */}
      <MonthlyBreakdownPanel accountId={accountId} categoryIds={categoryIds} />
    </div>
  )
}

// ── description → regex pattern ──────────────────────────────────────────────
// Strip banking noise, keep merchant-identifying words, build lookahead regex
// so "LIDL PURCHASE FEB 2026 REF#9912" and "LIDL STORE MAR 2026" both match.

const NOISE_RE =
  /\b(payment|transfer|purchase|transaction|debit|credit|card|pos|atm|ref|invoice|receipt|pagamento|transferencia|debito|compra|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\b|\d{4}[-/]\d{2}[-/]\d{2}|\d{2}[-/]\d{2}([-/]\d{2,4})?|#?\d{5,}/gi

function descriptionToRegexPattern(description: string): { pattern: string; isRegex: boolean } {
  const cleaned = description.replace(NOISE_RE, ' ').replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim()
  const words = cleaned
    .split(/\s+/)
    .filter((w) => w.length >= 3)
    .slice(0, 4)

  if (words.length === 0) return { pattern: description, isRegex: false }

  const escaped = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  if (escaped.length === 1) return { pattern: escaped[0], isRegex: true }

  // lookahead: matches if ALL words appear anywhere in the string, any order
  return { pattern: escaped.map((w) => `(?=.*${w})`).join(''), isRegex: true }
}

// ── category picker ───────────────────────────────────────────────────────────

function CategoryPicker({
  tx,
  categories,
  onCategoryChange,
}: {
  tx: Tx
  categories: Category[]
  onCategoryChange: (txId: number, cat: Category) => void
}) {
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)

  const handleSelect = async (cat: Category) => {
    setOpen(false)
    setPending(true)
    try {
      await updateTransactionCategoryFn({ data: { id: tx.id, categoryId: cat.id } })
      const { pattern, isRegex } = descriptionToRegexPattern(tx.description)
      await addRuleFn({ data: { pattern, categoryId: cat.id, isRegex, priority: 0 } })
      onCategoryChange(tx.id, cat)
    } finally {
      setPending(false)
    }
  }

  const label = tx.categoryName ? `${tx.categoryIcon} ${tx.categoryName}` : '—'

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          className={cn(
            'w-32 truncate text-left text-xs text-[#444] transition-colors hover:text-[#888]',
            pending && 'opacity-40',
          )}
          disabled={pending}
        >
          {label}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-56 border-[#2a2a2a] bg-[#0a0a0a] p-0 font-mono" align="start">
        <Command className="bg-transparent">
          <CommandInput
            placeholder="search…"
            className="h-8 border-b border-[#2a2a2a] text-xs text-[#888] placeholder:text-[#444]"
          />
          <CommandList>
            <CommandEmpty className="py-4 text-center text-xs text-[#444]">no categories</CommandEmpty>
            <CommandGroup>
              {categories.map((cat) => (
                <CommandItem
                  key={cat.id}
                  value={`${cat.name} ${cat.icon}`}
                  onSelect={() => handleSelect(cat)}
                  className={cn(
                    'flex cursor-pointer items-center gap-2 text-xs',
                    cat.id === tx.categoryId ? 'text-emerald-400' : 'text-[#888]',
                  )}
                >
                  <span>{cat.icon}</span>
                  <span className="flex-1 truncate">{cat.name}</span>
                  {cat.id === tx.categoryId && <CheckIcon className="h-3 w-3 shrink-0" />}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}

// ── transaction row ───────────────────────────────────────────────────────────

function TxRow({ tx, accountId, accounts, categories, onCategoryChange }: {
  tx: Tx
  accountId: number | null
  accounts: Account[]
  categories: Category[]
  onCategoryChange: (txId: number, cat: Category) => void
}) {
  let signed: number
  if (accountId !== null) {
    signed = tx.fromAccountId === accountId ? -tx.amount : tx.amount
  } else {
    signed = tx.type === 'expense' ? -tx.amount : tx.type === 'income' ? tx.amount : 0
  }

  const fromName = accounts.find((a) => a.id === tx.fromAccountId)?.name
  const toName = accounts.find((a) => a.id === tx.toAccountId)?.name
  const accountLabel = accountId === null
    ? tx.type === 'transfer'
      ? `${fromName ?? '?'} → ${toName ?? '?'}`
      : (fromName ?? toName ?? '—')
    : null

  return (
    <div className="flex items-center gap-3 border border-transparent px-3 py-2 hover:border-[#1e1e1e] hover:bg-[#0d0d0d]">
      <p className="w-20 shrink-0 text-xs tabular-nums text-[#555]">{tx.date}</p>

      <p className="w-40 shrink-0 truncate text-xs text-[#d4d4d4]">{tx.description}</p>

      <div className="w-32 shrink-0">
        <CategoryPicker tx={tx} categories={categories} onCategoryChange={onCategoryChange} />
      </div>

      {accountLabel && (
        <p className="w-32 shrink-0 truncate text-[10px] text-[#333]">{accountLabel}</p>
      )}

      <div className="flex-1" />

      {tx.bankStatus && (
        <p className="shrink-0 text-[10px] text-[#3a3a3a]">{tx.bankStatus}</p>
      )}

      <p className="w-16 shrink-0 text-right text-[10px] text-[#444]">{tx.type}</p>

      <p
        className="w-24 shrink-0 text-right text-xs tabular-nums"
        style={{
          color: tx.type === 'transfer' ? '#555' : signed < 0 ? '#f87171' : '#34d399',
        }}
      >
        {tx.type === 'transfer' ? '↔ ' : signed < 0 ? '-' : '+'}
        {Math.abs(tx.amount).toLocaleString('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
      </p>
    </div>
  )
}
