import { useState, useEffect, useRef, useCallback } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { getAccountsFn } from '#/server/accounts'
import { getTransactionsFn } from '#/server/transactions'

const PAGE_SIZE = 50

export const Route = createFileRoute('/')({
  loader: () => getAccountsFn(),
  component: Dashboard,
})

type Account = Awaited<ReturnType<typeof getAccountsFn>>[number]
type Tx = Awaited<ReturnType<typeof getTransactionsFn>>[number]

function Dashboard() {
  const accounts = Route.useLoaderData()
  const [selectedId, setSelectedId] = useState<number | null>(
    accounts[0]?.id ?? null,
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
            {accounts.map((acc) => (
              <AccountRow
                key={acc.id}
                acc={acc}
                selected={selectedId === acc.id}
                onClick={() => setSelectedId(acc.id)}
              />
            ))}

            <div className="mt-4 border-t border-[#1a1a1a] pt-3">
              <div className="flex justify-between text-xs text-[#555]">
                <span>{accounts.length} account{accounts.length !== 1 ? 's' : ''}</span>
                <span className="tabular-nums text-[#888]">
                  net&nbsp;
                  {accounts
                    .reduce((sum, a) => sum + (a.type === 'credit' ? -a.balance : a.balance), 0)
                    .toLocaleString('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── transactions panel ── */}
      <div className="flex-1 overflow-hidden">
        {selectedId !== null ? (
          <TransactionPanel
            key={selectedId}
            accountId={selectedId}
            account={accounts.find((a) => a.id === selectedId)!}
          />
        ) : (
          <div className="flex h-full items-center justify-center">
            <p className="text-xs text-[#333]">select an account</p>
          </div>
        )}
      </div>
    </div>
  )
}

// ── account row ───────────────────────────────────────────────────────────────

function AccountRow({
  acc,
  selected,
  onClick,
}: {
  acc: Account
  selected: boolean
  onClick: () => void
}) {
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
        <p className={`truncate text-xs ${selected ? 'text-emerald-400' : 'text-[#d4d4d4]'}`}>
          {acc.name}
        </p>
        <p className="text-[10px] text-[#555]">{acc.type}</p>
      </div>
      <p
        className="shrink-0 text-xs tabular-nums"
        style={{ color: acc.balance < 0 ? '#f87171' : '#34d399' }}
      >
        {acc.balance < 0 ? '-' : ''}
        {Math.abs(acc.balance).toLocaleString('en', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })}
      </p>
    </button>
  )
}

// ── transaction panel with infinite scroll ────────────────────────────────────

function TransactionPanel({ accountId, account }: { accountId: number; account: Account }) {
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
        data: { accountId, limit: PAGE_SIZE, offset },
      })
      setRows((prev) => [...prev, ...page])
      setOffset((o) => o + page.length)
      if (page.length < PAGE_SIZE) setHasMore(false)
    } finally {
      setLoading(false)
    }
  }, [accountId, offset, loading, hasMore])

  // Intersection observer for infinite scroll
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

  // Initial load — runs once on mount; loadMore excluded intentionally (stable on first render)
  const loadMoreRef = useRef(loadMore)
  loadMoreRef.current = loadMore
  useEffect(() => { loadMoreRef.current() }, [])

  return (
    <div className="flex h-full flex-col">
      <div className="shrink-0 px-6 py-8">
        <p className="mb-1 text-xs tracking-widest text-emerald-500/70">TRANSACTIONS</p>
        <h2 className="text-xl font-bold text-[#d4d4d4]">
          {account.icon} {account.name}
        </h2>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-4">
      {rows.length === 0 && !loading ? (
        <p className="text-xs text-[#444]">no transactions yet</p>
      ) : (
        <div className="space-y-px">
          {rows.map((tx) => (
            <TxRow key={tx.id} tx={tx} accountId={accountId} />
          ))}
        </div>
      )}

      {/* sentinel — observed for infinite scroll trigger */}
      <div ref={sentinelRef} className="h-8" />

      {loading && (
        <p className="py-4 text-center text-xs text-[#444]">loading…</p>
      )}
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

function TxRow({ tx, accountId }: { tx: Tx; accountId: number }) {
  const isExpense = tx.fromAccountId === accountId
  const signed = isExpense ? -tx.amount : tx.amount

  return (
    <div className="flex items-center gap-3 border border-transparent px-3 py-2 hover:border-[#1e1e1e] hover:bg-[#0d0d0d]">
      <p className="w-20 shrink-0 text-xs tabular-nums text-[#555]">{tx.date}</p>

      <p className="w-48 shrink-0 truncate text-xs text-[#d4d4d4]">{tx.description}</p>

      <p className="w-36 shrink-0 truncate text-xs text-[#444]">
        {tx.categoryName ? `${tx.categoryIcon} ${tx.categoryName}` : '—'}
      </p>

      <div className="flex-1" />

      {tx.bankStatus && (
        <p className="shrink-0 text-[10px] text-[#3a3a3a]">{tx.bankStatus}</p>
      )}

      <p className="w-16 shrink-0 text-right text-[10px] text-[#444]">{tx.type}</p>

      <p
        className="shrink-0 text-xs tabular-nums"
        style={{ color: signed < 0 ? '#f87171' : '#34d399' }}
      >
        {signed < 0 ? '-' : '+'}
        {Math.abs(signed).toLocaleString('en', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })}
      </p>
    </div>
  )
}
