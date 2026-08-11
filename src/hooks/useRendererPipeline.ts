'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useEditorStore } from '@/hooks/useEditorStore'
import { createMainThreadRenderBridge } from '@/lib/worker/RenderBridge'
import { createFontRegistry } from '@/lib/fonts/FontLoader'
import { isHarfBuzzReady, preloadHarfBuzz } from '@/lib/typography/HarfBuzz'
import type { WriterDocument } from '@/lib/document'

/** Returns true when the change that triggered a re-render is a text edit on the active block. */
function isActiveBlockTextEdit(prev: WriterDocument | null, next: WriterDocument): boolean {
  if (!prev) return true
  // Live text field changed
  if (prev.text !== next.text) return true
  // Active block's text content changed
  if (prev.activeBlockId !== next.activeBlockId) return false
  const prevBlock = prev.blocks?.find((b) => b.id === prev.activeBlockId)
  const nextBlock = next.blocks?.find((b) => b.id === next.activeBlockId)
  if (!prevBlock || !nextBlock) return true
  if ('text' in prevBlock && 'text' in nextBlock && prevBlock.text !== nextBlock.text) return true
  return false
}

export function useRendererPipeline() {
  const document = useEditorStore((s) => s.document)
  const setSvgMarkup = useEditorStore((s) => s.setSvgMarkup)
  const setRendering = useEditorStore((s) => s.setRendering)
  const setError = useEditorStore((s) => s.setError)
  const setInkBounds = useEditorStore((s) => s.setInkBounds)
  const setBlockBoundsMap = useEditorStore((s) => s.setBlockBoundsMap)
  const setDiagnosticsView = useEditorStore((s) => s.setDiagnosticsView)
  const bridge = useMemo(() => createMainThreadRenderBridge(), [])
  const fonts = useMemo(() => createFontRegistry(), [])
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const prevDocRef = useRef<WriterDocument | null>(null)
  const diagnosticsRef = useRef(bridge.getDiagnostics())
  // Bump when HarfBuzz finishes loading so a fallback first-paint can reshape.
  const [hbEpoch, setHbEpoch] = useState(0)

  useEffect(() => {
    let cancelled = false
    void preloadHarfBuzz().then((ok) => {
      if (!cancelled && ok) setHbEpoch((n) => n + 1)
    })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    if (timer.current) clearTimeout(timer.current)
    const debounceMs = isActiveBlockTextEdit(prevDocRef.current, document) ? 40 : 150
    prevDocRef.current = document
    timer.current = setTimeout(async () => {
      setRendering(true)
      const t0 = performance.now()
      try {
        for (const f of document.customFonts) {
          await fonts.loadCustom(f.id, f.name, f.dataUrl)
        }
        await fonts.load(document.fontId)
        // Ensure WASM is ready before scene build (shared promise with preload).
        await preloadHarfBuzz()
        const scene = await bridge.buildScene(document)
        const out = await bridge.render(scene, document)
        if (!cancelled) {
          setSvgMarkup(out.markup)
          setInkBounds(scene.meta.inkBounds)
          const map: Record<string, { x: number; y: number; width: number; height: number }> = {}
          for (const g of scene.inkGroups ?? []) {
            map[g.blockId] = g.inkBounds
          }
          setBlockBoundsMap(map)
          setError(null)
          diagnosticsRef.current = bridge.getDiagnostics()
          const snap = diagnosticsRef.current
          const fullTiming = snap.timings.find((t) => t.stage === 'full')
          setDiagnosticsView(
            scene.diagnostics?.glyphCount ?? snap.glyphCount,
            fullTiming?.ms ?? performance.now() - t0,
          )
          if (!isHarfBuzzReady()) {
            // Soft signal only — don't block the canvas.
            console.warn('[Renderer] HarfBuzz not ready; Arabic may appear unjoined')
          }
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e))
      } finally {
        if (!cancelled) setRendering(false)
      }
    }, debounceMs)
    return () => {
      cancelled = true
      if (timer.current) clearTimeout(timer.current)
    }
  }, [
    document,
    hbEpoch,
    bridge,
    fonts,
    setSvgMarkup,
    setRendering,
    setError,
    setInkBounds,
    setBlockBoundsMap,
    setDiagnosticsView,
  ])

  return { bridge, diagnosticsRef }
}
