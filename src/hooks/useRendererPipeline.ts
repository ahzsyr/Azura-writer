'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useEditorStore } from '@/hooks/useEditorStore'
import {
  createMainThreadRenderBridge,
} from '@/lib/worker/RenderBridge'
import type { RenderParams } from '@/lib/worker/RenderBridge'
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

function blockTransformsKey(doc: WriterDocument): string {
  return JSON.stringify({
    top: doc.blockTransform,
    blocks: doc.blocks?.map((b) => ({ id: b.id, t: b.blockTransform })),
  })
}

function isTransformEdit(prev: WriterDocument | null, next: WriterDocument): boolean {
  if (!prev) return false
  return blockTransformsKey(prev) !== blockTransformsKey(next)
}

/** Typography + layout fields that reshape glyph geometry. */
function typographyKey(doc: WriterDocument): string {
  return JSON.stringify({
    fontId: doc.fontId,
    textDirection: doc.textDirection,
    fontSize: doc.layout.fontSize,
    letterSpacing: doc.layout.letterSpacing,
    lineSpacing: doc.layout.lineSpacing,
    margins: doc.layout.margins,
    penPressure: doc.layout.penPressure,
    blocks: doc.blocks?.map((b) => ({
      id: b.id,
      fontId: b.style.fontId,
      fontSize: b.style.fontSize,
      letterSpacing: b.style.letterSpacing,
      lineSpacing: b.style.lineSpacing,
      textDirection: b.style.textDirection,
    })),
  })
}

function isTypographyEdit(prev: WriterDocument | null, next: WriterDocument): boolean {
  if (!prev) return false
  return typographyKey(prev) !== typographyKey(next)
}

/**
 * Fingerprint of everything that affects ink geometry / materials, excluding
 * block move/scale/rotate (those are applied live in the editor layers).
 */
function renderingFingerprint(doc: WriterDocument): string {
  return JSON.stringify({
    text: doc.text,
    fontId: doc.fontId,
    penId: doc.penId,
    penParamOverrides: doc.penParamOverrides,
    effects: doc.effects,
    paperId: doc.paperId,
    paperOverrides: doc.paperOverrides,
    uploadedPaperUrl: doc.uploadedPaperUrl,
    layout: doc.layout,
    writingMotion: doc.writingMotion,
    pageSize: doc.pageSize,
    orientation: doc.orientation,
    customPage: doc.customPage,
    activePageId: doc.activePageId,
    activeBlockId: doc.activeBlockId,
    textDirection: doc.textDirection,
    blocks: doc.blocks?.map((b) => ({
      id: b.id,
      type: b.type,
      pageId: b.pageId,
      text: 'text' in b ? b.text : null,
      date: 'date' in b ? `${b.date}:${b.format}:${b.dateSource}` : null,
      imageUrl: 'imageUrl' in b ? b.imageUrl : null,
      imageWidthPt: 'imageWidthPt' in b ? b.imageWidthPt : null,
      style: b.style,
      writingMotion: b.writingMotion,
      effects: b.effects,
      visible: b.visible !== false,
      zIndex: b.zIndex,
    })),
  })
}

/** True when the only rendering-relevant change is block move/scale/rotate. */
function isTransformOnlyEdit(prev: WriterDocument | null, next: WriterDocument): boolean {
  if (!prev) return false
  return (
    renderingFingerprint(prev) === renderingFingerprint(next) && isTransformEdit(prev, next)
  )
}

export function useRendererPipeline() {
  const document = useEditorStore((s) => s.document)
  const transformBaseline = useEditorStore((s) => s.transformBaseline)
  const setSvgMarkup = useEditorStore((s) => s.setSvgMarkup)
  const setEditorLayers = useEditorStore((s) => s.setEditorLayers)
  const setRendering = useEditorStore((s) => s.setRendering)
  const setError = useEditorStore((s) => s.setError)
  const setInkBounds = useEditorStore((s) => s.setInkBounds)
  const setBlockBoundsMap = useEditorStore((s) => s.setBlockBoundsMap)
  const setDiagnosticsView = useEditorStore((s) => s.setDiagnosticsView)
  // Main-thread bridge: HarfBuzz joins Arabic correctly.
  // Worker bridge is available but historically fell back to unjoined glyphs when
  // HB could not load without `document` — keep main thread as the editor path.
  const bridge = useMemo(() => createMainThreadRenderBridge(), [])
  const fonts = useMemo(() => createFontRegistry(), [])
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const prevDocRef = useRef<WriterDocument | null>(null)
  const renderGenRef = useRef(0)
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
    if (timer.current) clearTimeout(timer.current)

    const prevDoc = prevDocRef.current
    const transformOnly = isTransformOnlyEdit(prevDoc, document)
    const typographyEdit = isTypographyEdit(prevDoc, document)
    prevDocRef.current = document

    // Live editor layers handle move/scale/rotate — skip SVG rebuild for those.
    // Never skip typography/layout reshapes.
    if (transformOnly && !typographyEdit) {
      return
    }

    if (typographyEdit) {
      bridge.invalidateGeometryCaches()
    }

    const debounceMs = typographyEdit || isActiveBlockTextEdit(prevDoc, document)
      ? 40
      : transformBaseline
        ? 16
        : isTransformEdit(prevDoc, document)
          ? 16
          : 150

    const gen = ++renderGenRef.current
    timer.current = setTimeout(async () => {
      setRendering(true)
      const t0 = performance.now()
      try {
        for (const f of document.customFonts) {
          // Skip re-decode/parse when already loaded — critical on Safari.
          if (!fonts.get(f.id)) {
            await fonts.loadCustom(f.id, f.name, f.dataUrl)
          }
        }
        await fonts.load(document.fontId)
        await preloadHarfBuzz()
        const renderParams: RenderParams = {
          activePageId: document.activePageId,
          quality: 'high',
        }
        const scene = await bridge.buildScene(document, renderParams)
        const out = await bridge.render(scene, document)
        // Only the latest scheduled render may commit — avoids stale typography.
        if (gen !== renderGenRef.current) return
        setSvgMarkup(out.markup)
        setEditorLayers({
          paperMarkup: out.paperMarkup ?? '',
          svgDefsMarkup: out.defsMarkup ?? '',
          inkLayers: out.inkLayers ?? [],
        })
        setInkBounds(scene.meta.inkBounds)
        const map: Record<string, { x: number; y: number; width: number; height: number }> = {
          // Keep prior bounds so older boxes stay clickable while a new block renders.
          ...useEditorStore.getState().blockBoundsMap,
        }
        for (const g of scene.inkGroups ?? []) {
          map[g.blockId] = g.inkBounds
        }
        for (const layer of out.inkLayers ?? []) {
          map[layer.blockId] = layer.bounds
        }
        // Drop bounds for blocks that no longer exist.
        const live = new Set(document.blocks.map((b) => b.id))
        for (const id of Object.keys(map)) {
          if (!live.has(id)) delete map[id]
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
          console.warn('[Renderer] HarfBuzz not ready; Arabic may appear unjoined')
        }
      } catch (e) {
        if (gen === renderGenRef.current) {
          setError(e instanceof Error ? e.message : String(e))
        }
      } finally {
        if (gen === renderGenRef.current) setRendering(false)
      }
    }, debounceMs)
    return () => {
      if (timer.current) clearTimeout(timer.current)
    }
  }, [
    document,
    transformBaseline,
    hbEpoch,
    bridge,
    fonts,
    setSvgMarkup,
    setEditorLayers,
    setRendering,
    setError,
    setInkBounds,
    setBlockBoundsMap,
    setDiagnosticsView,
  ])

  return { bridge, diagnosticsRef }
}
