import { createFileRoute } from '@tanstack/react-router'
import { FileDropzone } from '#/components/ui/file-dropzone'

export const Route = createFileRoute('/import')({ component: ImportPage })

function ImportPage() {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center pb-9 font-mono">
      <div className="w-full max-w-lg px-4">
        <p className="mb-1 text-xs tracking-widest text-emerald-500/70">IMPORT</p>
        <h1 className="mb-2 text-2xl font-bold text-[#d4d4d4]">Upload a document</h1>
        <p className="mb-8 text-sm text-[#555]">
          Drop any document to extract, analyse, and organise its contents.
        </p>
        <FileDropzone
          accept=".pdf,.doc,.docx,.txt,.md"
          onFiles={(files) => console.log(files)}
        />
      </div>
    </div>
  )
}
