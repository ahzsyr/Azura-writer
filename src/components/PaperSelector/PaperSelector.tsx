'use client'

import { useRef } from 'react'
import { useEditorStore } from '@/hooks/useEditorStore'
import { PAPER_PRESETS } from '@/lib/paper/Engine'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Button } from '@/components/ui/button'

/** Decode uploaded image/PDF pages at enough pixels for 300 DPI story exports. */
const PAPER_MAX_EDGE_PX = 4096

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file'))
    reader.readAsDataURL(file)
  })
}

export function PaperSelector() {
  const paperId = useEditorStore((s) => s.document.paperId)
  const setPaperId = useEditorStore((s) => s.setPaperId)
  const setUploadedPaperUrl = useEditorStore((s) => s.setUploadedPaperUrl)
  const inputRef = useRef<HTMLInputElement>(null)

  async function onUpload(file: File) {
    if (file.type === 'application/pdf') {
      const pdfjs = await import('pdfjs-dist')
      pdfjs.GlobalWorkerOptions.workerSrc = new URL(
        'pdfjs-dist/build/pdf.worker.min.mjs',
        import.meta.url,
      ).toString()
      const data = await file.arrayBuffer()
      const pdf = await pdfjs.getDocument({ data }).promise
      const page = await pdf.getPage(1)
      const base = page.getViewport({ scale: 1 })
      const scale = Math.min(
        PAPER_MAX_EDGE_PX / Math.max(base.width, base.height),
        8,
      )
      const viewport = page.getViewport({ scale: Math.max(scale, 2) })
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(viewport.width)
      canvas.height = Math.round(viewport.height)
      const canvasContext = canvas.getContext('2d')!
      await page.render({ canvas, canvasContext, viewport }).promise
      setUploadedPaperUrl(canvas.toDataURL('image/jpeg', 0.92))
      setPaperId('blank')
    } else {
      // data: URLs work in SVG preview and canvas export; blob: fails in SVG-as-image.
      const url = await readFileAsDataUrl(file)
      setUploadedPaperUrl(url)
      setPaperId('blank')
    }
  }

  return (
    <div className="space-y-2">
      <Select value={paperId} onValueChange={setPaperId}>
        <SelectTrigger>
          <SelectValue placeholder="Select paper" />
        </SelectTrigger>
        <SelectContent>
          {PAPER_PRESETS.map((p) => (
            <SelectItem key={p.id} value={p.id}>
              {p.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <input
        ref={inputRef}
        type="file"
        accept="image/*,application/pdf"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) void onUpload(file)
        }}
      />
      <Button type="button" variant="outline" size="sm" className="w-full" onClick={() => inputRef.current?.click()}>
        Upload image or PDF background
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="w-full"
        onClick={() => setUploadedPaperUrl(null)}
      >
        Clear custom background
      </Button>
    </div>
  )
}
