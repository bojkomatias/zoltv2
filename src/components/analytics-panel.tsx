import { useEffect, useState } from 'react'
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { getAnalyticsFn } from '#/server/transactions'

type Analytics = Awaited<ReturnType<typeof getAnalyticsFn>>

interface Props {
  accountId: number | null
  categoryIds: number[]
  dateFrom: string
  dateTo: string
}

const fmt = (n: number) =>
  Math.abs(n).toLocaleString('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export function AnalyticsPanel({ accountId, categoryIds, dateFrom, dateTo }: Props) {
  const [data, setData] = useState<Analytics | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setLoading(true)
    setError(null)
    getAnalyticsFn({
      data: {
        accountId: accountId ?? undefined,
        categoryIds: categoryIds.length > 0 ? categoryIds : undefined,
        dateFrom,
        dateTo,
      },
    })
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoading(false))
  }, [accountId, categoryIds, dateFrom, dateTo])

  if (error) {
    return (
      <div className="shrink-0 border-b border-[#1a1a1a] px-6 py-3 text-xs text-red-400">
        analytics error: {error}
      </div>
    )
  }

  if (loading || !data) {
    return (
      <div className="shrink-0 border-b border-[#1a1a1a] px-6 py-3 text-xs text-[#333]">
        loading analytics…
      </div>
    )
  }

  const { summary, timeSeries, categoryBreakdown } = data

  const hasTimeSeries = timeSeries.length > 0
  const hasCategories = categoryBreakdown.length > 0

  return (
    <div className="shrink-0 space-y-4 border-b border-[#1a1a1a] px-6 py-4">
      {/* ── summary cards ── */}
      <div className="grid grid-cols-4 gap-3">
        {[
          { label: 'income', value: summary.income, color: '#34d399' },
          { label: 'expense', value: summary.expense, color: '#f87171' },
          { label: 'net', value: summary.net, color: summary.net >= 0 ? '#34d399' : '#f87171' },
          { label: 'transactions', value: summary.txCount, color: '#888', noFmt: true },
        ].map(({ label, value, color, noFmt }) => (
          <div key={label} className="border border-[#1a1a1a] bg-[#060606] px-3 py-2">
            <p className="mb-1 text-[10px] text-[#444]">{label}</p>
            <p className="text-sm tabular-nums font-medium" style={{ color }}>
              {noFmt ? value : (value < 0 ? '-' : '') + fmt(value)}
            </p>
          </div>
        ))}
      </div>

      {/* ── charts ── */}
      {(hasTimeSeries || hasCategories) && (
        <div className={`grid gap-4 ${hasCategories ? 'grid-cols-[1fr_200px]' : 'grid-cols-1'}`}>
          {/* bar chart */}
          {hasTimeSeries && (
            <div className="h-40">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={timeSeries} barCategoryGap="30%" margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
                  <XAxis
                    dataKey="period"
                    tick={{ fontSize: 9, fill: '#444' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v: string) => v.slice(5)} // strip year
                  />
                  <YAxis
                    tick={{ fontSize: 9, fill: '#444' }}
                    axisLine={false}
                    tickLine={false}
                    width={40}
                    tickFormatter={(v: number) =>
                      v >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v)
                    }
                  />
                  <Tooltip
                    contentStyle={{ background: '#0a0a0a', border: '1px solid #2a2a2a', borderRadius: 0, fontSize: 11, fontFamily: 'monospace' }}
                    labelStyle={{ color: '#888' }}
                    formatter={(v) => [fmt(Number(v)), '']}
                  />
                  <Bar dataKey="income" fill="#34d399" opacity={0.8} radius={[2, 2, 0, 0]} />
                  <Bar dataKey="expense" fill="#f87171" opacity={0.8} radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* donut */}
          {hasCategories && (
            <div className="flex items-center gap-3">
              <div className="h-40 w-40 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryBreakdown}
                      dataKey="total"
                      nameKey="categoryName"
                      cx="50%"
                      cy="50%"
                      innerRadius="55%"
                      outerRadius="85%"
                      strokeWidth={0}
                    >
                      {categoryBreakdown.map((entry) => (
                        <Cell key={entry.categoryId} fill={entry.categoryColor} opacity={0.85} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{ background: '#0a0a0a', border: '1px solid #2a2a2a', borderRadius: 0, fontSize: 11, fontFamily: 'monospace' }}
                      formatter={(v, _name, props) => [
                        `${fmt(Number(v))} (${(props as { payload?: { pct?: number } }).payload?.pct ?? 0}%)`,
                        (props as { payload?: { categoryName?: string } }).payload?.categoryName ?? '',
                      ]}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="min-w-0 space-y-1">
                {categoryBreakdown.slice(0, 6).map((c) => (
                  <div key={c.categoryId} className="flex items-center gap-1.5 text-[10px]">
                    <span
                      className="h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{ background: c.categoryColor }}
                    />
                    <span className="truncate text-[#555]">{c.categoryIcon} {c.categoryName}</span>
                    <span className="ml-auto shrink-0 tabular-nums text-[#444]">{c.pct}%</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
