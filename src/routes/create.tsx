import { useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { createAccountFn } from '#/server/accounts'
import { ACCOUNT_TYPES } from '#/db/schema'
import { Label } from '#/components/ui/label'
import { Input } from '#/components/ui/input'
import { Textarea } from '#/components/ui/textarea'
import { Button } from '#/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#/components/ui/select'

export const Route = createFileRoute('/create')({ component: CreateAccount })

const DEFAULTS = {
  name: '',
  type: '' as (typeof ACCOUNT_TYPES)[number] | '',
  currency: 'EUR',
  balance: '0',
  color: '#00FF88',
  icon: '💳',
  notes: '',
}

function CreateAccount() {
  const navigate = useNavigate()
  const [form, setForm] = useState(DEFAULTS)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  const set =
    (field: keyof typeof DEFAULTS) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setForm((f) => ({ ...f, [field]: e.target.value }))

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.type) return setError('Account type is required')
    setError(null)
    setPending(true)
    try {
      await createAccountFn({
        data: {
          name: form.name,
          type: form.type,
          currency: form.currency,
          balance: Number(form.balance),
          color: form.color,
          icon: form.icon,
          notes: form.notes || null,
        },
      })
      navigate({ to: '/' })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error')
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="flex min-h-svh flex-col items-center justify-center pb-9 font-mono">
      <div className="w-full max-w-md px-4">
        <p className="mb-1 text-xs tracking-widest text-emerald-500/70">
          ACCOUNTS
        </p>
        <h1 className="mb-6 text-2xl font-bold text-[#d4d4d4]">New account</h1>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Name */}
          <div className="space-y-1.5">
            <Label className="text-xs text-[#888]">Name</Label>
            <Input
              value={form.name}
              onChange={set('name')}
              required
              maxLength={64}
              placeholder="e.g. Main Checking"
              className="border-[#2a2a2a] bg-[#0d0d0d] text-[#d4d4d4] placeholder:text-[#333] focus-visible:ring-emerald-500/40"
            />
          </div>

          {/* Type */}
          <div className="space-y-1.5">
            <Label className="text-xs text-[#888]">Type</Label>
            <Select
              value={form.type}
              onValueChange={(v) =>
                setForm((f) => ({
                  ...f,
                  type: v as (typeof ACCOUNT_TYPES)[number],
                }))
              }
            >
              <SelectTrigger className="border-[#2a2a2a] bg-[#0d0d0d] text-[#d4d4d4] focus:ring-emerald-500/40">
                <SelectValue placeholder="Select type…" />
              </SelectTrigger>
              <SelectContent className="border-[#2a2a2a] bg-[#0d0d0d] font-mono text-[#d4d4d4]">
                {ACCOUNT_TYPES.map((t) => (
                  <SelectItem
                    key={t}
                    value={t}
                    className="focus:bg-[#1a1a1a] focus:text-emerald-400"
                  >
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Currency + Balance row */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs text-[#888]">Currency</Label>
              <Input
                value={form.currency}
                onChange={set('currency')}
                maxLength={3}
                placeholder="EUR"
                className="border-[#2a2a2a] bg-[#0d0d0d] text-[#d4d4d4] placeholder:text-[#333] focus-visible:ring-emerald-500/40 uppercase"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-[#888]">Initial balance</Label>
              <Input
                type="number"
                step="0.01"
                value={form.balance}
                onChange={set('balance')}
                className="border-[#2a2a2a] bg-[#0d0d0d] text-[#d4d4d4] focus-visible:ring-emerald-500/40"
              />
            </div>
          </div>

          {/* Icon + Color row */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs text-[#888]">Icon</Label>
              <Input
                value={form.icon}
                onChange={set('icon')}
                maxLength={2}
                placeholder="💳"
                className="border-[#2a2a2a] bg-[#0d0d0d] text-[#d4d4d4] placeholder:text-[#333] focus-visible:ring-emerald-500/40"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-[#888]">Color</Label>
              <div className="flex gap-2">
                <input
                  type="color"
                  value={form.color}
                  onChange={set('color')}
                  className="h-9 w-9 cursor-pointer rounded border border-[#2a2a2a] bg-[#0d0d0d] p-0.5"
                />
                <Input
                  value={form.color}
                  onChange={set('color')}
                  maxLength={7}
                  placeholder="#00FF88"
                  className="border-[#2a2a2a] bg-[#0d0d0d] font-mono text-[#d4d4d4] placeholder:text-[#333] focus-visible:ring-emerald-500/40"
                />
              </div>
            </div>
          </div>

          {/* Notes */}
          <div className="space-y-1.5">
            <Label className="text-xs text-[#888]">
              Notes <span className="text-[#444]">(optional)</span>
            </Label>
            <Textarea
              value={form.notes}
              onChange={set('notes')}
              maxLength={500}
              rows={3}
              placeholder="Any additional context…"
              className="resize-none border-[#2a2a2a] bg-[#0d0d0d] text-[#d4d4d4] placeholder:text-[#333] focus-visible:ring-emerald-500/40"
            />
          </div>

          {error && <p className="text-xs text-red-400">{error}</p>}

          <div className="flex gap-3 pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={() => navigate({ to: '/' })}
              className="flex-1 border-[#2a2a2a] bg-transparent text-[#666] hover:bg-[#141414] hover:text-[#aaa]"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={pending}
              className="flex-1 bg-emerald-600 text-black hover:bg-emerald-500 disabled:opacity-50"
            >
              {pending ? 'Creating…' : 'Create account'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
