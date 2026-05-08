import { useState, useEffect } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { FileDropzone } from '#/components/ui/file-dropzone'
import { Label } from '#/components/ui/label'
import { Input } from '#/components/ui/input'
import { Button } from '#/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#/components/ui/select'
import {
  detectCsvFn,
  previewCsvFn,
  getImportProfilesFn,
  saveImportProfileFn,
  updateImportProfileFn,
  deleteImportProfileFn,
  commitImportFn,
} from '#/server/importer'
import { getAccountsFn } from '#/server/accounts'
import { checkDuplicatesFn } from '#/server/transactions'
import { knownDateFormats } from '#/models/schemas'
import type { ImportRow, InsertImportProfile } from '#/models/schemas'

export const Route = createFileRoute('/import')({
  loader: async () => {
    const [profiles, accounts] = await Promise.all([
      getImportProfilesFn(),
      getAccountsFn(),
    ])
    return { profiles, accounts }
  },
  component: ImportPage,
})

// ─── types ────────────────────────────────────────────────────────────────────

interface Preview {
  preview: ImportRow[]
  allRows: ImportRow[]
  total: number
  errorCount: number
  errors: Array<{ line: number; raw: string; message: string }>
}

type Profile = Awaited<ReturnType<typeof getImportProfilesFn>>[number]

const EMPTY_FORM: InsertImportProfile = {
  accountId: 0,
  colDate: '',
  colAmount: '',
  colDescription: '',
  dateFormat: 'yyyy-MM-dd',
  delimiter: ',',
  skipRows: 0,
  amountNegate: false,
  colType: null,
  typeExpenseValue: null,
  typeExcludeValues: null,
  colStatus: null,
  statusExcludeValues: null,
  statusIncludeValues: null,
  colOriginalAmount: null,
  colOriginalCurrency: null,
  colCategory: null,
}

// ─── page ─────────────────────────────────────────────────────────────────────

function ImportPage() {
  const { profiles: initialProfiles, accounts } = Route.useLoaderData()

  const [profiles, setProfiles] = useState(initialProfiles)

  // file state
  const [content, setContent] = useState<string | null>(null)
  const [fileName, setFileName] = useState<string | null>(null)
  const [headers, setHeaders] = useState<string[]>([])
  const [detecting, setDetecting] = useState(false)
  const [detectError, setDetectError] = useState<string | null>(null)

  // profile mode: pick existing or define new/edit
  const [mode, setMode] = useState<'existing' | 'new'>(
    initialProfiles.length > 0 ? 'existing' : 'new',
  )
  const [selectedId, setSelectedId] = useState<number | null>(
    initialProfiles[0]?.id ?? null,
  )
  // editingId: set when editing an existing profile (null = creating new)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [form, setForm] = useState<InsertImportProfile>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  // delete confirmation state
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null)
  const [deleting, setDeleting] = useState(false)

  // account selection + import state
  const [accountId, setAccountId] = useState<number | null>(
    accounts[0]?.id ?? null,
  )
  const [importing, setImporting] = useState(false)
  const [importResult, setImportResult] = useState<{
    imported: number
    skipped: number
    failed: number
    skippedRows: ImportRow[]
  } | null>(null)
  const [importError, setImportError] = useState<string | null>(null)
  const [skippedCollapsed, setSkippedCollapsed] = useState(true)

  // preview state
  const [preview, setPreview] = useState<Preview | null>(null)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [previewing, setPreviewing] = useState(false)

  // duplicate check state
  const [duplicateIndices, setDuplicateIndices] = useState<Set<number>>(
    new Set(),
  )
  // selectedIndices = rows queued for import (checked). duplicates start unchecked.
  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(new Set())
  const [checking, setChecking] = useState(false)
  const [rowFilter, setRowFilter] = useState<'all' | 'duplicates'>('all')

  // re-check duplicates whenever preview or accountId changes
  useEffect(() => {
    if (!preview || !accountId) {
      setDuplicateIndices(new Set())
      setSelectedIndices(new Set())
      return
    }
    // pre-select all rows; deselect duplicates once we know them
    setSelectedIndices(new Set(preview.allRows.map((_, i) => i)))
    let cancelled = false
    setChecking(true)
    checkDuplicatesFn({ data: { rows: preview.allRows, accountId } })
      .then((indices) => {
        if (!cancelled) {
          const dups = new Set(indices)
          setDuplicateIndices(dups)
          setSelectedIndices(
            new Set(
              preview.allRows.map((_, i) => i).filter((i) => !dups.has(i)),
            ),
          )
        }
      })
      .finally(() => {
        if (!cancelled) setChecking(false)
      })
    return () => {
      cancelled = true
    }
  }, [preview, accountId])

  function toggleRow(idx: number) {
    setSelectedIndices((prev) => {
      const next = new Set(prev)
      if (next.has(idx)) next.delete(idx)
      else next.add(idx)
      return next
    })
  }

  function selectAll() {
    if (!preview) return
    setSelectedIndices(new Set(preview.allRows.map((_, i) => i)))
  }

  function selectNone() {
    setSelectedIndices(new Set())
  }

  function selectNonDuplicates() {
    if (!preview) return
    setSelectedIndices(
      new Set(
        preview.allRows
          .map((_, i) => i)
          .filter((i) => !duplicateIndices.has(i)),
      ),
    )
  }

  // ── helpers ──────────────────────────────────────────────────────────────

  async function runPreview(fileContent: string, profile: InsertImportProfile) {
    setPreviewing(true)
    setPreviewError(null)
    try {
      const result = await previewCsvFn({
        data: { content: fileContent, profile },
      })
      setPreview(result)
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : 'Parse failed')
      setPreview(null)
    } finally {
      setPreviewing(false)
    }
  }

  // ── file drop ─────────────────────────────────────────────────────────────

  async function handleFiles(files: File[]) {
    if (!files.length) return
    const file = files[0]
    setFileName(file.name)
    setContent(null)
    setHeaders([])
    setPreview(null)
    setDetectError(null)
    setDetecting(true)
    try {
      const text = await file.text()
      setContent(text)
      const { headers: h, delimiter } = await detectCsvFn({
        data: { content: text },
      })
      setHeaders(h)
      setForm((f) => ({ ...f, delimiter }))
      if (mode === 'existing' && selectedId !== null) {
        const p = profiles.find((pr) => pr.id === selectedId)
        if (p) await runPreview(text, p as unknown as InsertImportProfile)
      }
    } catch (err) {
      setDetectError(err instanceof Error ? err.message : 'Could not read file')
    } finally {
      setDetecting(false)
    }
  }

  // ── existing profile select ───────────────────────────────────────────────

  async function handleSelectProfile(id: number) {
    setSelectedId(id)
    setPreview(null)
    const p = profiles.find((pr) => pr.id === id)
    if (p) {
      setAccountId(p.accountId)
      if (content)
        await runPreview(content, p as unknown as InsertImportProfile)
    }
  }

  // ── edit profile ──────────────────────────────────────────────────────────

  function handleEditProfile(p: Profile) {
    setEditingId(p.id)
    setForm({
      accountId: p.accountId,
      colDate: p.colDate,
      colAmount: p.colAmount,
      colDescription: p.colDescription,
      dateFormat: p.dateFormat as InsertImportProfile['dateFormat'],
      delimiter: p.delimiter,
      skipRows: p.skipRows,
      amountNegate: p.amountNegate,
      colType: p.colType ?? null,
      typeExpenseValue: p.typeExpenseValue ?? null,
      typeExcludeValues: p.typeExcludeValues ?? null,
      colStatus: p.colStatus ?? null,
      statusExcludeValues: p.statusExcludeValues ?? null,
      statusIncludeValues: p.statusIncludeValues ?? null,
      colOriginalAmount: p.colOriginalAmount ?? null,
      colOriginalCurrency: p.colOriginalCurrency ?? null,
      colCategory: p.colCategory ?? null,
    })
    setMode('new')
    setSaveError(null)
  }

  function handleCancelEdit() {
    setEditingId(null)
    setForm(EMPTY_FORM)
    setSaveError(null)
  }

  // ── delete profile ────────────────────────────────────────────────────────

  async function handleDeleteProfile(id: number) {
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id)
      return
    }
    setDeleting(true)
    try {
      await deleteImportProfileFn({ data: { id } })
      setProfiles((prev) => prev.filter((p) => p.id !== id))
      if (selectedId === id)
        setSelectedId(profiles.find((p) => p.id !== id)?.id ?? null)
      setConfirmDeleteId(null)
    } finally {
      setDeleting(false)
    }
  }

  // ── save (create or update) + preview ─────────────────────────────────────

  async function handleSaveAndPreview() {
    setSaveError(null)
    setSaving(true)
    try {
      const saved =
        editingId !== null
          ? await updateImportProfileFn({
              data: { id: editingId, profile: form },
            })
          : await saveImportProfileFn({ data: form })
      setProfiles((prev) => {
        const idx = prev.findIndex((p) => p.id === saved.id)
        return idx >= 0
          ? prev.map((p) => (p.id === saved.id ? saved : p))
          : [...prev, saved]
      })
      setEditingId(null)
      setSelectedId(saved.id)
      setAccountId(saved.accountId)
      setMode('existing')
      if (content)
        await runPreview(content, saved as unknown as InsertImportProfile)
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  // ── test parse (before saving) ────────────────────────────────────────────

  async function handleTestParse() {
    if (!content) return
    await runPreview(content, form)
  }

  // ── commit import ─────────────────────────────────────────────────────────

  async function handleCommitImport() {
    if (!preview || !accountId) return
    setImporting(true)
    setImportError(null)
    setImportResult(null)
    try {
      const rows = preview.allRows.filter((_, i) => selectedIndices.has(i))
      const result = await commitImportFn({
        data: { rows, accountId, forceImport: true },
      })
      setImportResult(result)
      setPreview(null)
      setDuplicateIndices(new Set())
      setSelectedIndices(new Set())
      setRowFilter('all')
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Import failed')
    } finally {
      setImporting(false)
    }
  }

  // ── form field helpers ────────────────────────────────────────────────────

  const setField =
    <TKey extends keyof InsertImportProfile>(key: TKey) =>
    (value: InsertImportProfile[TKey]) =>
      setForm((f) => ({ ...f, [key]: value }))

  const headerOptions = headers.map((h) => ({ label: h, value: h }))

  const formReady =
    form.accountId > 0 && form.colDate && form.colAmount && form.colDescription

  const canTestParse = !!(formReady && content)

  // ─────────────────────────────────────────────────────────────────────────

  return (
    <div className="flex min-h-svh flex-col pb-9 font-mono">
      <div className="mx-auto w-full max-w-3xl px-4 py-12">
        <p className="mb-1 text-xs tracking-widest text-emerald-500/70">
          IMPORT
        </p>
        <h1 className="mb-8 text-2xl font-bold text-[#d4d4d4]">Import CSV</h1>

        {/* ── saved profiles management ── always visible ── */}
        <div className="mb-10">
          <div className="mb-3 flex items-baseline justify-between">
            <p className="text-xs text-[#555]">saved profiles</p>
            {mode !== 'new' && (
              <button
                onClick={() => {
                  setEditingId(null)
                  setForm(EMPTY_FORM)
                  setMode('new')
                }}
                className="text-xs text-[#555] transition-colors hover:text-emerald-400"
              >
                + new profile
              </button>
            )}
          </div>

          {profiles.length === 0 ? (
            <p className="text-xs text-[#333]">no profiles saved yet</p>
          ) : (
            <div className="space-y-px">
              {profiles.map((p) => {
                const acct = accounts.find((a) => a.id === p.accountId)
                return (
                  <div
                    key={p.id}
                    className={`flex items-center gap-3 border px-3 py-2 text-xs transition-colors ${
                      selectedId === p.id && mode === 'existing'
                        ? 'border-[#2a2a2a] bg-[#0d0d0d] text-emerald-400'
                        : 'border-transparent text-[#666]'
                    }`}
                  >
                    <button
                      className="min-w-0 flex-1 text-left"
                      onClick={() => {
                        setMode('existing')
                        handleSelectProfile(p.id)
                      }}
                    >
                      <span className="block truncate font-medium">
                        {acct
                          ? `${acct.icon} ${acct.name}`
                          : `account #${p.accountId}`}
                      </span>
                      <span className="text-[10px] text-[#444]">
                        {p.colDate} · {p.colAmount} · {p.colDescription}
                        {p.delimiter !== ',' ? ` · delim "${p.delimiter}"` : ''}
                      </span>
                    </button>

                    <button
                      onClick={() => handleEditProfile(p)}
                      className="shrink-0 text-[#444] transition-colors hover:text-[#aaa]"
                    >
                      edit
                    </button>

                    <button
                      onClick={() => handleDeleteProfile(p.id)}
                      disabled={deleting && confirmDeleteId === p.id}
                      className={`shrink-0 transition-colors ${
                        confirmDeleteId === p.id
                          ? 'text-red-400 hover:text-red-300'
                          : 'text-[#444] hover:text-red-400'
                      }`}
                    >
                      {confirmDeleteId === p.id ? 'confirm?' : 'delete'}
                    </button>

                    {confirmDeleteId === p.id && (
                      <button
                        onClick={() => setConfirmDeleteId(null)}
                        className="shrink-0 text-[#444] transition-colors hover:text-[#888]"
                      >
                        cancel
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* ── new / edit profile form ── */}
        {mode === 'new' && (
          <div className="mb-10 space-y-4 border border-[#1a1a1a] p-4">
            <div className="flex items-baseline justify-between">
              <p className="text-xs text-[#555]">
                {editingId !== null ? 'editing profile' : 'new profile'}
              </p>
              {editingId !== null && (
                <button
                  onClick={handleCancelEdit}
                  className="text-xs text-[#444] hover:text-[#888]"
                >
                  cancel
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs text-[#555]">Account</Label>
                <Select
                  value={form.accountId > 0 ? form.accountId.toString() : ''}
                  onValueChange={(v) => setField('accountId')(Number(v))}
                >
                  <SelectTrigger className="border-[#2a2a2a] bg-[#0a0a0a] text-[#d4d4d4] focus:ring-emerald-500/40">
                    <SelectValue placeholder="select account…" />
                  </SelectTrigger>
                  <SelectContent className="border-[#2a2a2a] bg-[#0a0a0a] font-mono text-[#d4d4d4]">
                    {accounts.map((a) => (
                      <SelectItem
                        key={a.id}
                        value={a.id.toString()}
                        className="focus:bg-[#1a1a1a] focus:text-emerald-400"
                      >
                        {a.icon} {a.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-[#555]">Delimiter</Label>
                <Input
                  value={form.delimiter}
                  onChange={(e) => setField('delimiter')(e.target.value)}
                  maxLength={1}
                  className="border-[#2a2a2a] bg-[#0a0a0a] text-[#d4d4d4] focus-visible:ring-emerald-500/40"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4">
              {(
                [
                  ['Date column', 'colDate'],
                  ['Amount column', 'colAmount'],
                  ['Description column', 'colDescription'],
                ] as const
              ).map(([label, field]) => (
                <div key={field} className="space-y-1.5">
                  <Label className="text-xs text-[#555]">{label}</Label>
                  <ColSelect
                    options={headerOptions}
                    value={form[field]}
                    onChange={(v) => setField(field)(v)}
                  />
                </div>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs text-[#555]">Date format</Label>
                <Select
                  value={form.dateFormat}
                  onValueChange={(v) =>
                    setField('dateFormat')(
                      v as InsertImportProfile['dateFormat'],
                    )
                  }
                >
                  <SelectTrigger className="border-[#2a2a2a] bg-[#0a0a0a] text-[#d4d4d4] focus:ring-emerald-500/40">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="border-[#2a2a2a] bg-[#0a0a0a] font-mono text-[#d4d4d4]">
                    {knownDateFormats.map((f) => (
                      <SelectItem
                        key={f}
                        value={f}
                        className="focus:bg-[#1a1a1a] focus:text-emerald-400"
                      >
                        {f}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-[#555]">Skip rows</Label>
                <Input
                  type="number"
                  min={0}
                  value={form.skipRows}
                  onChange={(e) => setField('skipRows')(Number(e.target.value))}
                  className="border-[#2a2a2a] bg-[#0a0a0a] text-[#d4d4d4] focus-visible:ring-emerald-500/40"
                />
              </div>
              <div className="flex items-end pb-0.5 gap-2">
                <input
                  id="negate"
                  type="checkbox"
                  checked={form.amountNegate}
                  onChange={(e) => setField('amountNegate')(e.target.checked)}
                  className="accent-emerald-500"
                />
                <Label
                  htmlFor="negate"
                  className="cursor-pointer text-xs text-[#555]"
                >
                  negate amounts
                </Label>
              </div>
            </div>

            {/* optional: type column */}
            <div className="grid grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs text-[#555]">
                  Type column <span className="text-[#444]">(optional)</span>
                </Label>
                <ColSelect
                  options={[
                    { label: '— none —', value: '__none__' },
                    ...headerOptions,
                  ]}
                  value={form.colType ?? '__none__'}
                  onChange={(v) =>
                    setField('colType')(v === '__none__' ? null : v)
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-[#555]">
                  Expense value{' '}
                  <span className="text-[#444]">(in type col)</span>
                </Label>
                <Input
                  value={form.typeExpenseValue ?? ''}
                  onChange={(e) =>
                    setField('typeExpenseValue')(e.target.value || null)
                  }
                  placeholder="e.g. Débito"
                  className="border-[#2a2a2a] bg-[#0a0a0a] text-[#d4d4d4] placeholder:text-[#333] focus-visible:ring-emerald-500/40"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-[#555]">Skip if type is</Label>
                <Input
                  value={form.typeExcludeValues ?? ''}
                  onChange={(e) =>
                    setField('typeExcludeValues')(e.target.value || null)
                  }
                  placeholder="referral_cashback,fee"
                  className="border-[#2a2a2a] bg-[#0a0a0a] text-[#d4d4d4] placeholder:text-[#333] focus-visible:ring-emerald-500/40"
                />
              </div>
            </div>

            {/* optional: status column */}
            <div className="grid grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs text-[#555]">
                  Status column <span className="text-[#444]">(optional)</span>
                </Label>
                <ColSelect
                  options={[
                    { label: '— none —', value: '__none__' },
                    ...headerOptions,
                  ]}
                  value={form.colStatus ?? '__none__'}
                  onChange={(v) =>
                    setField('colStatus')(v === '__none__' ? null : v)
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-[#555]">Skip if status is</Label>
                <Input
                  value={form.statusExcludeValues ?? ''}
                  onChange={(e) =>
                    setField('statusExcludeValues')(e.target.value || null)
                  }
                  placeholder="pending,cancelled"
                  className="border-[#2a2a2a] bg-[#0a0a0a] text-[#d4d4d4] placeholder:text-[#333] focus-visible:ring-emerald-500/40"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-[#555]">
                  Only import if status is
                </Label>
                <Input
                  value={form.statusIncludeValues ?? ''}
                  onChange={(e) =>
                    setField('statusIncludeValues')(e.target.value || null)
                  }
                  placeholder="cleared,settled"
                  className="border-[#2a2a2a] bg-[#0a0a0a] text-[#d4d4d4] placeholder:text-[#333] focus-visible:ring-emerald-500/40"
                />
              </div>
            </div>

            {/* optional: original amount + currency + category */}
            <div className="grid grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs text-[#555]">
                  Original amount column{' '}
                  <span className="text-[#444]">(optional)</span>
                </Label>
                <ColSelect
                  options={[
                    { label: '— none —', value: '__none__' },
                    ...headerOptions,
                  ]}
                  value={form.colOriginalAmount ?? '__none__'}
                  onChange={(v) =>
                    setField('colOriginalAmount')(v === '__none__' ? null : v)
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-[#555]">
                  Original currency column{' '}
                  <span className="text-[#444]">(optional)</span>
                </Label>
                <ColSelect
                  options={[
                    { label: '— none —', value: '__none__' },
                    ...headerOptions,
                  ]}
                  value={form.colOriginalCurrency ?? '__none__'}
                  onChange={(v) =>
                    setField('colOriginalCurrency')(v === '__none__' ? null : v)
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-[#555]">
                  Category column{' '}
                  <span className="text-[#444]">(optional)</span>
                </Label>
                <ColSelect
                  options={[
                    { label: '— none —', value: '__none__' },
                    ...headerOptions,
                  ]}
                  value={form.colCategory ?? '__none__'}
                  onChange={(v) =>
                    setField('colCategory')(v === '__none__' ? null : v)
                  }
                />
              </div>
            </div>

            {saveError && <p className="text-xs text-red-400">{saveError}</p>}

            <div className="flex justify-end gap-3">
              <Button
                variant="outline"
                onClick={handleTestParse}
                disabled={!canTestParse || previewing}
                className="border-[#2a2a2a] bg-transparent text-[#888] hover:bg-[#111] hover:text-[#ccc] disabled:opacity-40"
              >
                {previewing ? 'parsing…' : 'test parse'}
              </Button>
              <Button
                onClick={handleSaveAndPreview}
                disabled={!formReady || saving}
                className="bg-emerald-600 text-black hover:bg-emerald-500 disabled:opacity-40"
              >
                {saving
                  ? 'saving…'
                  : editingId !== null
                    ? 'update & preview'
                    : 'save & preview'}
              </Button>
            </div>
          </div>
        )}

        {/* ── dropzone ── */}
        <div className="mb-2">
          <p className="mb-3 text-xs text-[#555]">drop a file to import</p>
          <FileDropzone accept=".csv" onFiles={handleFiles} />
        </div>

        {detecting && (
          <p className="mt-4 text-xs text-[#555]">
            detecting columns in{' '}
            <span className="text-emerald-500">{fileName}</span>…
          </p>
        )}
        {detectError && (
          <p className="mt-4 text-xs text-red-400">{detectError}</p>
        )}

        {/* detected columns + profile picker (file loaded, existing mode) */}
        {headers.length > 0 && mode === 'existing' && (
          <div className="mt-6">
            <p className="mb-4 text-xs text-[#555]">
              detected:{' '}
              <span className="text-[#888]">{headers.join(', ')}</span>
            </p>
            {profiles.length === 0 && (
              <p className="text-xs text-[#444]">
                create a profile above to start importing
              </p>
            )}
          </div>
        )}

        {/* ── preview ── */}
        {previewing && (
          <p className="mt-8 text-xs text-[#555]">
            parsing{' '}
            <span className="animate-pulse text-emerald-500">{fileName}</span>…
          </p>
        )}

        {previewError && (
          <div className="mt-6 border border-red-900/40 bg-red-950/20 p-3 text-xs text-red-400">
            <p className="mb-1 font-bold">Parse error</p>
            <pre className="whitespace-pre-wrap break-all">{previewError}</pre>
          </div>
        )}

        {preview && !previewing && (
          <div className="mt-8">
            {/* ── stats + filter tabs + bulk controls ── */}
            <div className="mb-3 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 text-xs">
                <button
                  onClick={() => setRowFilter('all')}
                  className={
                    rowFilter === 'all'
                      ? 'text-emerald-400'
                      : 'text-[#444] hover:text-[#888]'
                  }
                >
                  all ({preview.total})
                </button>
                {(checking || duplicateIndices.size > 0) && (
                  <button
                    onClick={() => setRowFilter('duplicates')}
                    className={
                      rowFilter === 'duplicates'
                        ? 'text-amber-400'
                        : 'text-[#444] hover:text-amber-500'
                    }
                  >
                    {checking ? (
                      <span className="animate-pulse">duplicates…</span>
                    ) : (
                      `duplicates (${duplicateIndices.size})`
                    )}
                  </button>
                )}
                {preview.errorCount > 0 && (
                  <span className="text-red-400">
                    {preview.errorCount} errors
                  </span>
                )}
              </div>
              <div className="flex gap-3 text-[10px] text-[#444]">
                <button onClick={selectAll} className="hover:text-emerald-400">
                  select all
                </button>
                {duplicateIndices.size > 0 && (
                  <button
                    onClick={selectNonDuplicates}
                    className="hover:text-amber-400"
                  >
                    skip duplicates
                  </button>
                )}
                <button onClick={selectNone} className="hover:text-red-400">
                  select none
                </button>
              </div>
            </div>

            {/* ── row table ── */}
            {(() => {
              const hasOriginal = preview.allRows.some(
                (r) => r.originalAmount != null,
              )
              const hasStatus = preview.allRows.some(
                (r) => r.bankStatus != null,
              )
              const visibleRows = preview.allRows
                .map((row, i) => ({ row, i }))
                .filter(
                  ({ i }) => rowFilter === 'all' || duplicateIndices.has(i),
                )
              return (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#1e1e1e]">
                        <th className="w-6 pb-2 pr-3" />
                        <th className="pb-2 pr-6 text-left font-normal text-[#555]">
                          date
                        </th>
                        <th className="pb-2 pr-6 text-right font-normal text-[#555]">
                          amount
                        </th>
                        {hasOriginal && (
                          <th className="pb-2 pr-6 text-right font-normal text-[#555]">
                            original
                          </th>
                        )}
                        {hasStatus && (
                          <th className="pb-2 pr-6 text-left font-normal text-[#555]">
                            status
                          </th>
                        )}
                        <th className="pb-2 text-left font-normal text-[#555]">
                          description
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleRows.map(({ row, i }) => {
                        const isDup = duplicateIndices.has(i)
                        const isSelected = selectedIndices.has(i)
                        return (
                          <tr
                            key={i}
                            onClick={() => toggleRow(i)}
                            className={`cursor-pointer border-b transition-colors hover:bg-[#0d0d0d] ${
                              isDup
                                ? isSelected
                                  ? 'border-amber-900/20 bg-amber-950/10'
                                  : 'border-amber-900/10 bg-amber-950/5 opacity-50'
                                : isSelected
                                  ? 'border-[#111]'
                                  : 'border-[#111] opacity-30'
                            }`}
                          >
                            <td className="py-1.5 pr-3">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => toggleRow(i)}
                                onClick={(e) => e.stopPropagation()}
                                className={
                                  isDup
                                    ? 'accent-amber-500'
                                    : 'accent-emerald-500'
                                }
                              />
                            </td>
                            <td className="py-1.5 pr-6 tabular-nums text-[#888]">
                              {row.date}
                            </td>
                            <td
                              className="py-1.5 pr-6 text-right tabular-nums"
                              style={{
                                color: row.amount < 0 ? '#f87171' : '#34d399',
                              }}
                            >
                              {row.amount < 0 ? '-' : '+'}
                              {Math.abs(row.amount).toFixed(2)}
                            </td>
                            {hasOriginal && (
                              <td className="py-1.5 pr-6 text-right tabular-nums text-[#666]">
                                {row.originalAmount != null
                                  ? `${row.originalCurrency ?? ''} ${Math.abs(row.originalAmount).toFixed(2)}`
                                  : '—'}
                              </td>
                            )}
                            {hasStatus && (
                              <td className="py-1.5 pr-6 text-[#666]">
                                {row.bankStatus ?? '—'}
                              </td>
                            )}
                            <td className="max-w-xs py-1.5 text-[#d4d4d4]">
                              <span className="truncate block">
                                {row.description}
                              </span>
                              {isDup && (
                                <span
                                  className={`text-[10px] ${isSelected ? 'text-amber-400' : 'text-amber-700'}`}
                                >
                                  {isSelected
                                    ? 'duplicate — importing anyway'
                                    : 'duplicate — will skip'}
                                </span>
                              )}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                  {visibleRows.length === 0 &&
                    rowFilter === 'duplicates' &&
                    !checking && (
                      <p className="py-6 text-center text-xs text-[#444]">
                        no duplicates found
                      </p>
                    )}
                </div>
              )
            })()}

            {preview.errors.length > 0 && (
              <div className="mt-4 border border-red-900/30 bg-red-950/10 p-3">
                <p className="mb-2 text-xs font-bold text-red-400">
                  Parse errors
                </p>
                {preview.errors.map((e) => (
                  <p key={e.line} className="text-xs text-red-400/70">
                    line {e.line}: {e.message}
                  </p>
                ))}
              </div>
            )}

            <div className="mt-6 flex items-center justify-end gap-4">
              <div className="flex items-center gap-2">
                <span className="text-xs text-[#555]">into account</span>
                <Select
                  value={accountId?.toString() ?? ''}
                  onValueChange={(v) => setAccountId(Number(v))}
                >
                  <SelectTrigger className="h-8 w-48 border-[#2a2a2a] bg-[#0a0a0a] text-xs text-[#d4d4d4] focus:ring-emerald-500/40">
                    <SelectValue placeholder="select account…" />
                  </SelectTrigger>
                  <SelectContent className="border-[#2a2a2a] bg-[#0a0a0a] font-mono text-[#d4d4d4]">
                    {accounts.map((a) => (
                      <SelectItem
                        key={a.id}
                        value={a.id.toString()}
                        className="text-xs focus:bg-[#1a1a1a] focus:text-emerald-400"
                      >
                        {a.icon} {a.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button
                onClick={handleCommitImport}
                disabled={
                  !accountId ||
                  importing ||
                  checking ||
                  selectedIndices.size === 0
                }
                className="bg-emerald-600 text-black hover:bg-emerald-500 disabled:opacity-40"
              >
                {importing
                  ? 'importing…'
                  : `import ${selectedIndices.size} rows →`}
              </Button>
            </div>

            {importError && (
              <p className="mt-3 text-right text-xs text-red-400">
                {importError}
              </p>
            )}
          </div>
        )}

        {importResult && (
          <div className="mt-8 border border-emerald-900/40 bg-emerald-950/20 text-xs">
            <div className="px-4 py-3">
              <p className="mb-1 font-bold text-emerald-400">Import complete</p>
              <p className="text-[#888]">
                <span className="text-emerald-400">
                  {importResult.imported}
                </span>{' '}
                imported
                {importResult.skipped > 0 && (
                  <button
                    onClick={() => setSkippedCollapsed((c) => !c)}
                    className="ml-2 text-amber-500 hover:text-amber-400"
                  >
                    · {importResult.skipped} skipped{' '}
                    {skippedCollapsed ? '▸' : '▾'}
                  </button>
                )}
                {importResult.failed > 0 && (
                  <span>
                    {' '}
                    ·{' '}
                    <span className="text-red-400">
                      {importResult.failed}
                    </span>{' '}
                    failed
                  </span>
                )}
              </p>
            </div>
            {importResult.skipped > 0 && !skippedCollapsed && (
              <div className="border-t border-emerald-900/30 px-4 pb-3 pt-2 space-y-px">
                {importResult.skippedRows.map((row, i) => (
                  <div
                    key={`${row.date}-${row.description}-${i}`}
                    className="flex gap-4 text-amber-500/50"
                  >
                    <span className="w-20 shrink-0 tabular-nums">
                      {row.date}
                    </span>
                    <span
                      className="w-20 shrink-0 text-right tabular-nums"
                      style={{ color: row.amount < 0 ? '#7f4040' : '#3d6b52' }}
                    >
                      {row.amount < 0 ? '-' : '+'}
                      {Math.abs(row.amount).toFixed(2)}
                    </span>
                    <span className="truncate text-[#555]">
                      {row.description}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

// ── tiny reusable column selector ─────────────────────────────────────────────

function ColSelect({
  options,
  value,
  onChange,
}: {
  options: { label: string; value: string }[]
  value: string
  onChange: (v: string) => void
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="border-[#2a2a2a] bg-[#0a0a0a] text-[#d4d4d4] focus:ring-emerald-500/40">
        <SelectValue placeholder="select column…" />
      </SelectTrigger>
      <SelectContent className="border-[#2a2a2a] bg-[#0a0a0a] font-mono text-[#d4d4d4]">
        {options.map((o) => (
          <SelectItem
            key={o.value}
            value={o.value}
            className="focus:bg-[#1a1a1a] focus:text-emerald-400"
          >
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
