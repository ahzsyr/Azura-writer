'use client'

import { useEffect } from 'react'
import { useEditorStore } from '@/hooks/useEditorStore'
import { createMainThreadRenderBridge } from '@/lib/worker/RenderBridge'
import type { RenderParams } from '@/lib/worker/RenderBridge'
import { resolvePagePt } from '@/lib/units'

export default function PrintPage() {
  const document = useEditorStore((s) => s.document)
  const svgMarkup = useEditorStore((s) => s.svgMarkup)
  const setSvgMarkup = useEditorStore((s) => s.setSvgMarkup)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const bridge = createMainThreadRenderBridge()
      const printParams: RenderParams = { activePageId: document.activePageId, quality: 'high' }
      const scene = await bridge.buildScene(document, printParams)
      const out = await bridge.render(scene, document)
      if (!cancelled) {
        setSvgMarkup(out.markup)
        setTimeout(() => window.print(), 400)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [document, setSvgMarkup])

  const { widthPt, heightPt } = resolvePagePt(document)
  const w = widthPt as number
  const h = heightPt as number

  return (
    <div className="print-root flex min-h-screen items-center justify-center bg-white p-0">
      <style>{`
        @page { size: ${document.pageSize} ${document.orientation}; margin: 0; }
        @media print {
          body { margin: 0; }
          .no-print { display: none !important; }
        }
      `}</style>
      <div className="no-print fixed left-4 top-4 text-sm text-stone-500">Preparing print…</div>
      <div style={{ width: w, height: h }}>
        {svgMarkup ? (
          <div dangerouslySetInnerHTML={{ __html: svgMarkup.replace(/^<\?xml[^>]*>/, '') }} />
        ) : null}
      </div>
    </div>
  )
}
