import { useRef, useState } from 'react'
import { Upload } from 'lucide-react'
import { cn } from '#/lib/utils'

interface FileDropzoneProps {
  accept?: string
  onFiles?: (files: File[]) => void
  className?: string
}

export function FileDropzone({
  accept,
  onFiles,
  className,
}: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [selected, setSelected] = useState<File[]>([])

  function handleFiles(files: FileList | null) {
    if (!files?.length) return
    const arr = Array.from(files)
    setSelected(arr)
    onFiles?.(arr)
  }

  return (
    <div
      onClick={() => inputRef.current?.click()}
      onDragOver={(e) => {
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault()
        setDragging(false)
        handleFiles(e.dataTransfer.files)
      }}
      className={cn(
        'relative flex cursor-pointer flex-col items-center justify-center gap-4 rounded border border-dashed px-8 py-12 transition-all',
        dragging
          ? 'border-emerald-500/60 bg-emerald-950/20'
          : 'border-[#2a2a2a] bg-[#0d0d0d] hover:border-[#3a3a3a]',
        className,
      )}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple
        className="sr-only"
        onChange={(e) => handleFiles(e.target.files)}
      />

      <Upload
        className={cn(
          'h-5 w-5 transition-colors',
          dragging ? 'text-emerald-400' : 'text-[#444]',
        )}
      />

      {selected.length > 0 ? (
        <div className="text-center">
          <p className="text-sm text-[#d4d4d4]">
            {selected.length === 1
              ? selected[0].name
              : `${selected.length} files selected`}
          </p>
          <p className="mt-1 text-xs text-[#555]">click to change</p>
        </div>
      ) : (
        <div className="text-center">
          <p className="text-sm text-[#888]">
            drop files or{' '}
            <span className="text-emerald-500 underline decoration-emerald-500/30">
              browse
            </span>
          </p>
          <p className="mt-1 text-xs text-[#444]">pdf · doc · txt · md</p>
        </div>
      )}
    </div>
  )
}
