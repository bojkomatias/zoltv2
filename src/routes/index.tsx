import { createFileRoute, Link } from '@tanstack/react-router'
import { getAccountsFn } from '#/server/accounts'

export const Route = createFileRoute('/')({
  loader: () => getAccountsFn(),
  component: Dashboard,
})

function Dashboard() {
  const accounts = Route.useLoaderData()

  return (
    <div className="flex min-h-svh flex-col pb-9 font-mono">
      <div className="mx-auto w-full max-w-2xl px-4 py-12">
        <div className="mb-6 flex items-baseline justify-between">
          <div>
            <p className="mb-1 text-xs tracking-widest text-emerald-500/70">DASHBOARD</p>
            <h1 className="text-2xl font-bold text-[#d4d4d4]">Accounts</h1>
          </div>
          <Link
            to="/create"
            className="text-xs text-[#555] no-underline transition-colors hover:text-emerald-400"
          >
            <kbd className="mr-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded border border-[#2a2a2a] bg-[#141414] px-1 text-[10px] text-[#888]">
              C
            </kbd>
            new account
          </Link>
        </div>

        {accounts.length === 0 ? (
          <p className="text-sm text-[#444]">no accounts yet — press C to create one</p>
        ) : (
          <div className="space-y-px">
            {accounts.map((acc) => (
              <div
                key={acc.id}
                className="flex items-center gap-4 border border-transparent px-3 py-2.5 hover:border-[#1e1e1e] hover:bg-[#0d0d0d]"
              >
                <span className="text-lg leading-none">{acc.icon}</span>

                <div className="flex-1 min-w-0">
                  <p className="text-sm text-[#d4d4d4]">{acc.name}</p>
                  <p className="text-xs text-[#555]">{acc.type}</p>
                </div>

                <div className="text-right">
                  <p
                    className="text-sm tabular-nums"
                    style={{ color: acc.balance < 0 ? '#f87171' : '#34d399' }}
                  >
                    {acc.balance < 0 ? '-' : ''}
                    {acc.currency}&nbsp;
                    {Math.abs(acc.balance).toLocaleString('en', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </p>
                  <p className="text-xs text-[#444]">{acc.currency}</p>
                </div>

                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ background: acc.color }}
                />
              </div>
            ))}

            <div className="mt-4 border-t border-[#1a1a1a] pt-3">
              <div className="flex justify-between px-3 text-xs text-[#555]">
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
    </div>
  )
}
