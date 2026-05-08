import { useEffect } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'

const NAV = [
  { key: 'D', label: 'Dashboard', to: '/' },
  { key: 'I', label: 'Import', to: '/import' },
  { key: 'C', label: 'Create account', to: '/create' },
] as const

export function BottomBar() {
  const navigate = useNavigate()

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement).tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return
      if (e.metaKey || e.ctrlKey || e.altKey) return
      switch (e.key.toUpperCase()) {
        case 'D':
          navigate({ to: '/' })
          break
        case 'I':
          navigate({ to: '/import' })
          break
        case 'C':
          navigate({ to: '/create' })
          break
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [navigate])

  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 flex h-9 items-center border-t border-[#1e1e1e] bg-[#0a0a0a] px-4 font-mono text-xs select-none">
      <span className="mr-6 font-bold tracking-widest text-emerald-400">
        ZOLT
      </span>
      <div className="flex gap-5">
        {NAV.map(({ key, label, to }) => (
          <Link
            key={key}
            to={to}
            className="flex items-center gap-1.5 text-[#555] transition-colors hover:text-[#aaa] [&.active]:text-emerald-400"
          >
            <kbd className="inline-flex h-4 min-w-4 items-center justify-center rounded border border-[#2a2a2a] bg-[#141414] px-1 text-[10px] text-[#888]">
              {key}
            </kbd>
            <span>{label}</span>
          </Link>
        ))}
      </div>
    </div>
  )
}
