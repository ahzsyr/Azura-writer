'use client'

import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { useEditorStore } from '@/hooks/useEditorStore'
import { parseCsvToRows } from '@/lib/batch/csvParse'
import type { CsvNormalizedRow } from '@/lib/batch/csvParse'

export function CsvImportDialog() {
  const importCsvPages = useEditorStore((s) => s.importCsvPages)

  const fileRef = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<{
    rows: CsvNormalizedRow[]
    errors: Array<{ rowIndex: number; message: string }>
  } | null>(null)
  const [busy, setBusy] = useState(false)

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    const text = await file.text()
    const result = parseCsvToRows(text)
    setPreview(result)
    // Reset input so re-selecting the same file fires onChange again.
    e.target.value = ''
  }

  function onImport() {
    if (!preview || preview.rows.length === 0) return
    setBusy(true)
    try {
      importCsvPages(preview.rows)
      setPreview(null)
    } finally {
      setBusy(false)
    }
  }

  function onClear() {
    setPreview(null)
  }

  return (
    <div className="space-y-2">
      <input
        ref={fileRef}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        onChange={onFile}
      />
      <Button
        variant="secondary"
        className="w-full"
        onClick={() => fileRef.current?.click()}
        disabled={busy}
      >
        Import CSV…
      </Button>

      {preview && (
        <div className="rounded-md border ui-border bg-[var(--panel-muted)] p-3 space-y-2 text-sm">
          {preview.rows.length > 0 ? (
            <>
              <p className="font-medium">
                {preview.rows.length} row{preview.rows.length !== 1 ? 's' : ''} ready to import
              </p>
              <ul className="space-y-0.5 text-xs ui-muted max-h-32 overflow-y-auto">
                {preview.rows.slice(0, 3).map((r) => (
                  <li key={r.rowIndex} className="truncate">
                    {r.rowIndex}. {r.text}
                  </li>
                ))}
                {preview.rows.length > 3 && (
                  <li className="ui-muted">…and {preview.rows.length - 3} more</li>
                )}
              </ul>
            </>
          ) : (
            <p className="text-amber-600 text-xs">No valid rows found.</p>
          )}

          {preview.errors.length > 0 && (
            <div className="space-y-0.5">
              <p className="text-xs font-medium text-amber-600">
                {preview.errors.length} warning{preview.errors.length !== 1 ? 's' : ''}:
              </p>
              <ul className="text-xs text-amber-600 max-h-20 overflow-y-auto space-y-0.5">
                {preview.errors.slice(0, 5).map((err) => (
                  <li key={err.rowIndex}>Row {err.rowIndex}: {err.message}</li>
                ))}
                {preview.errors.length > 5 && (
                  <li>…and {preview.errors.length - 5} more</li>
                )}
              </ul>
            </div>
          )}

          <div className="flex gap-2 pt-1">
            <Button
              className="flex-1"
              onClick={onImport}
              disabled={busy || preview.rows.length === 0}
            >
              {busy ? 'Importing…' : `Add ${preview.rows.length} page${preview.rows.length !== 1 ? 's' : ''}`}
            </Button>
            <Button variant="ghost" onClick={onClear} disabled={busy}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
