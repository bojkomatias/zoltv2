import { useEffect, useState } from 'react'
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { getMonthlyBreakdownFn } from '#/server/transactions'

type Row = Awaited<ReturnType<typeof getMonthlyBreakdownFn>>[number]

interface Props {
  accountId: number | null
  categoryIds: number[]
}

const fmt = (n: number) =>
  Math.abs(n).toLocaleString('en', { minimumFractionDigits: 0, maximumFractionDigits: 0 })

const fmtFull = (n: number) =>
  Math.abs(n).toLocaleString('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export function MonthlyBreakdownPanel({ accountId, categoryIds }: Props) {
  const [data, setData] = useState<Row[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    getMonthlyBreakdownFn({
      data: {
        accountId: accountId ?? undefined,
        categoryIds: categoryIds.length > 0 ? categoryIds : undefined,
      },
    })
      .then(setData)
      .finally(() => setLoading(false))
  }, [accountId, categoryIds])

  return (
    <div className="shrink-0 border-t border-[#1a1a1a] px-6 py-4">
      <p className="mb-3 text-[10px] tracking-widest text-[#333]">MONTHLY BREAKDOWN</p>

      {loading ? (
        <p className="text-xs text-[#333]">loading…</p>
      ) : data.length === 0 ? (
        <p className="text-xs text-[#333]">no data</p>
      ) : (
        <div className="flex gap-6">
          <div className="h-44 flex-1 min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} barCategoryGap="30%" margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 9, fill: '#444' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: string) => v.slice(5)}
                />
                <YAxis
                  tick={{ fontSize: 9, fill: '#444' }}
                  axisLine={false}
                  tickLine={false}
                  width={42}
                  tickFormatter={(v: number) => (v >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v))}
                />
                <Tooltip
                  contentStyle={{
                    background: '#0a0a0a',
                    border: '1px solid #2a2a2a',
                    borderRadius: 0,
                    fontSize: 11,
                    fontFamily: 'monospace',
                  }}
                  labelStyle={{ color: '#888' }}
                  formatter={(v: unknown, name: unknown) => [fmtFull(Number(v)), String(name)]}
                />
                <Bar dataKey="income" fill="#34d399" opacity={0.8} radius={[2, 2, 0, 0]} />
                <Bar dataKey="expense" fill="#f87171" opacity={0.8} radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="w-64 shrink-0 overflow-y-auto max-h-44">
            <table className="w-full text-[10px] tabular-nums">
              <thead className="sticky top-0 bg-[#060606]">
                <tr className="text-[#333]">
                  <th className="pb-1 text-left font-normal">month</th>
                  <th className="pb-1 text-right font-normal">income</th>
                  <th className="pb-1 text-right font-normal">expense</th>
                  <th className="pb-1 text-right font-normal">net</th>
                </tr>
              </thead>
              <tbody>
                {[...data].reverse().map((r) => (
                  <tr key={r.month} className="border-t border-[#0f0f0f]">
                    <td className="py-0.5 text-[#444]">{r.month}</td>
                    <td className="py-0.5 text-right text-emerald-800">+{fmt(r.income)}</td>
                    <td className="py-0.5 text-right text-red-900">-{fmt(r.expense)}</td>
                    <td
                      className="py-0.5 text-right"
                      style={{ color: r.net >= 0 ? '#34d399' : '#f87171' }}
                    >
                      {r.net >= 0 ? '+' : '-'}{fmt(r.net)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
