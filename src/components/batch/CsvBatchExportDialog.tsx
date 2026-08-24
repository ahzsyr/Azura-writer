'use client'

import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { useEditorStore } from '@/hooks/useEditorStore'
import { parseCsvToRows } from '@/lib/batch/csvParse'
import { buildBatchDocument } from '@/lib/batch/batchDocument'
import { exportBookPdf } from '@/lib/export/bookPdf'
import { downloadBlob, exportScene } from '@/lib/export'
import { createRenderContext } from '@/lib/worker/RenderBridge'
import { buildDocumentScene } from '@/lib/rendering/RenderingEngine'
import type { CsvParseResult, CsvNormalizedRow } from '@/lib/batch/csvParse'

type BatchState =
  | { phase: 'idle' }
  | { phase: 'preview'; result: CsvParseResult }
  | { phase: 'exporting'; progress: { done: number; total: number } }
  | { phase: 'done' }
  | { phase: 'error'; message: string }

export function CsvBatchExportDialog() {
  const doc = useEditorStore((s) => s.document)

  const fileRef = useRef<HTMLInputElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  const [state, setState] = useState<BatchState>({ phase: 'idle' })
  const [includePngs, setIncludePngs] = useState(false)
  const [parsedRows, setParsedRows] = useState<CsvNormalizedRow[]>([])

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    const text = await file.text()
    const result = parseCsvToRows(text)
    setParsedRows(result.rows)
    setState({ phase: 'preview', result })
    e.target.value = ''
  }

  async function onExport() {
    if (parsedRows.length === 0) return
    const ac = new AbortController()
    abortRef.current = ac

    setState({ phase: 'exporting', progress: { done: 0, total: parsedRows.length } })

    try {
      const batchDoc = buildBatchDocument(doc, parsedRows)

      const pdfBlob = await exportBookPdf(batchDoc, {
        quality: 'production',
        signal: ac.signal,
        onProgress: ({ page, total }) =>
          setState({ phase: 'exporting', progress: { done: page, total } }),
      })

      const baseName = doc.docName.replace(/\.wrdoc$/i, '') || 'batch'
      downloadBlob(pdfBlob, `${baseName}-batch.pdf`)

      if (includePngs) {
        const JSZip = (await import('jszip')).default
        const zip = new JSZip()
        for (let i = 0; i < batchDoc.pages.length; i++) {
          if (ac.signal.aborted) break
          const pageId = batchDoc.pages[i]!.id
          setState({ phase: 'exporting', progress: { done: i + 1, total: batchDoc.pages.length } })
          const pageDoc = { ...batchDoc, activePageId: pageId }
          const ctx = createRenderContext(pageDoc, { quality: 'production' })
          const scene = await buildDocumentScene(ctx)
          const pngBlob = await exportScene(ctx, scene, { format: 'png', dpi: 300 })
          const bytes = new Uint8Array(await pngBlob.arrayBuffer())
          zip.file(`page-${String(i + 1).padStart(3, '0')}.png`, bytes)
        }
        const zipBlob = await zip.generateAsync({ type: 'blob' })
        downloadBlob(zipBlob, `${baseName}-batch-pngs.zip`)
      }

      setState({ phase: 'done' })
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setState({ phase: 'idle' })
      } else {
        setState({ phase: 'error', message: err instanceof Error ? err.message : 'Export failed' })
      }
    } finally {
      abortRef.current = null
    }
  }

  function onCancel() {
    abortRef.current?.abort()
  }

  function onReset() {
    setParsedRows([])
    setState({ phase: 'idle' })
  }

  const busy = state.phase === 'exporting'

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
        Batch export from CSV…
      </Button>

      {state.phase === 'preview' && (
        <div className="rounded-md border ui-border bg-[var(--panel-muted)] p-3 space-y-2 text-sm">
          <p className="font-medium">
            {parsedRows.length} row{parsedRows.length !== 1 ? 's' : ''} — exports {parsedRows.length} page{parsedRows.length !== 1 ? 's' : ''}
          </p>
          {state.result.errors.length > 0 && (
            <p className="text-xs text-amber-600">
              {state.result.errors.length} warning{state.result.errors.length !== 1 ? 's' : ''}
            </p>
          )}
          <div className="flex items-center gap-2">
            <Switch
              id="include-pngs"
              checked={includePngs}
              onCheckedChange={setIncludePngs}
            />
            <Label htmlFor="include-pngs" className="text-xs cursor-pointer">
              Also export ZIP of PNGs
            </Label>
          </div>
          <div className="flex gap-2 pt-1">
            <Button
              className="flex-1"
              onClick={onExport}
              disabled={parsedRows.length === 0}
            >
              Export PDF{includePngs ? ' + ZIP' : ''}
            </Button>
            <Button variant="ghost" onClick={onReset}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      {state.phase === 'exporting' && (
        <div className="rounded-md border ui-border bg-[var(--panel-muted)] p-3 space-y-2 text-sm">
          <p>
            Rendering page {state.progress.done} / {state.progress.total}…
          </p>
          <div className="w-full h-1 rounded-full bg-stone-200 overflow-hidden">
            <div
              className="h-full bg-stone-700 transition-all"
              style={{ width: `${(state.progress.done / state.progress.total) * 100}%` }}
            />
          </div>
          <Button variant="ghost" size="sm" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      )}

      {state.phase === 'done' && (
        <div className="rounded-md border ui-border bg-[var(--panel-muted)] p-3 space-y-2 text-sm">
          <p className="text-green-700">Export complete.</p>
          <Button variant="ghost" size="sm" onClick={onReset}>
            Close
          </Button>
        </div>
      )}

      {state.phase === 'error' && (
        <div className="rounded-md border border-red-300 bg-red-50 p-3 space-y-2 text-sm">
          <p className="text-red-700">{state.message}</p>
          <Button variant="ghost" size="sm" onClick={onReset}>
            Dismiss
          </Button>
        </div>
      )}
    </div>
  )
}
