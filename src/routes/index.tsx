import { useState, useEffect, useRef, useCallback } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { getAccountsFn } from '#/server/accounts'
import { getTransactionsFn } from '#/server/transactions'
import { getCategoriesFn } from '#/server/categories'
import { DateRangePicker } from '#/components/ui/date-range-picker'
import { CategoryMultiSelect } from '#/components/ui/category-multiselect'
import { AnalyticsPanel } from '#/components/analytics-panel'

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
              <TxRow key={tx.id} tx={tx} accountId={accountId} accounts={accounts} />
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
    </div>
  )
}

// ── transaction row ───────────────────────────────────────────────────────────

function TxRow({ tx, accountId, accounts }: { tx: Tx; accountId: number | null; accounts: Account[] }) {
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

      <p className="w-32 shrink-0 truncate text-xs text-[#444]">
        {tx.categoryName ? `${tx.categoryIcon} ${tx.categoryName}` : '—'}
      </p>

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
