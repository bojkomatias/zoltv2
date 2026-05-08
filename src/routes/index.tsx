import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/')({ component: Dashboard })

function Dashboard() {
  return (
    <div className="flex min-h-svh items-center justify-center pb-9">
      <p className="font-mono text-sm text-[#444]">dashboard</p>
    </div>
  )
}
