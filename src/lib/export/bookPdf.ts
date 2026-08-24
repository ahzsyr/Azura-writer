/**
 * First-class multi-page / whole-book PDF export — Phase E1.
 *
 * Extension point from ARCHITECTURE.md: "Multi-page iteration over DocumentScene per page".
 * Logic moved out of ExportDialog into lib so MenuBar, TopToolbar, and batch CSV can all use it.
 */

import type { WriterDocument } from '@/lib/document'
import type { QualityTier } from '@/lib/rendering/RenderContext'
import { createRenderContext } from '@/lib/worker/RenderBridge'
import { buildDocumentScene } from '@/lib/rendering/RenderingEngine'
import { exportScene } from '@/lib/export/index'

export type BookPdfOptions = {
  /** Render quality. Default: 'production'. */
  quality?: QualityTier
  /** Page IDs to include. Default: all visible pages in document order. */
  pageIds?: string[]
  signal?: AbortSignal
  onProgress?: (p: { page: number; total: number }) => void
}

/**
 * Render every requested page as a PDF and merge into a single Blob.
 * Uses the frozen PdfExporter per page, then merges with pdf-lib.
 *
 * Determinism: rendering uses document/block seeds only — no random reseeding.
 */
export async function exportBookPdf(
  doc: WriterDocument,
  options: BookPdfOptions = {},
): Promise<Blob> {
  const quality = options.quality ?? 'production'

  const allVisible = doc.pages.filter((p) => p.visible !== false)
  const targetIds = options.pageIds ?? allVisible.map((p) => p.id)
  const pageIds = targetIds.filter((id) => allVisible.some((p) => p.id === id))

  if (pageIds.length === 0) {
    throw new Error('exportBookPdf: no visible pages to export')
  }

  const { PDFDocument } = await import('pdf-lib')
  const mergedPdf = await PDFDocument.create()
  const total = pageIds.length

  for (let i = 0; i < total; i++) {
    if (options.signal?.aborted) {
      throw new DOMException('PDF export cancelled', 'AbortError')
    }
    const pageId = pageIds[i]!
    options.onProgress?.({ page: i + 1, total })

    const pageDoc = { ...doc, activePageId: pageId }
    const ctx = createRenderContext(pageDoc, { quality })
    const scene = await buildDocumentScene(ctx)
    const blob = await exportScene(ctx, scene, { format: 'pdf' })
    const bytes = new Uint8Array(await blob.arrayBuffer())
    const srcPdf = await PDFDocument.load(bytes)
    const [srcPage] = await mergedPdf.copyPages(srcPdf, [0])
    mergedPdf.addPage(srcPage)
  }

  options.onProgress?.({ page: total, total })
  const bytes = await mergedPdf.save()
  return new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' })
}
