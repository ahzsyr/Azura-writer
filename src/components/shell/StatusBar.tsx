'use client'

import { useEffect, useState } from 'react'
import { useEditorStore } from '@/hooks/useEditorStore'
import { Button } from '@/components/ui/button'
import type { DiagnosticsSnapshot } from '@/lib/diagnostics/DiagnosticsService'
import {
  containsArabic,
  getHarfBuzzLoadError,
  isHarfBuzzReady,
} from '@/lib/typography/HarfBuzz'
import { getBuildLabel, getBuildTooltip } from '@/lib/buildInfo'

export function StatusBar({
  getSnapshot,
}: {
  getSnapshot: () => DiagnosticsSnapshot
}) {
  const glyphCount = useEditorStore((s) => s.glyphCount)
  const lastRenderMs = useEditorStore((s) => s.lastRenderMs)
  const isRendering = useEditorStore((s) => s.isRendering)
  const zoom = useEditorStore((s) => s.zoom)
  const setZoom = useEditorStore((s) => s.setZoom)
  const animation = useEditorStore((s) => s.animation)
  const saveStatus = useEditorStore((s) => s.saveStatus)
  const text = useEditorStore((s) => s.document.text)
  const pages = useEditorStore((s) => s.document.pages)
  const activePageId = useEditorStore((s) => s.document.activePageId)
  const [diagOpen, setDiagOpen] = useState(false)
  const [snap, setSnap] = useState<DiagnosticsSnapshot | null>(null)
  // Tick so we re-read HarfBuzz readiness after async WASM load.
  const [, setHbTick] = useState(0)

  useEffect(() => {
    setHbTick((n) => n + 1)
  }, [text, glyphCount, lastRenderMs, isRendering])

  const shapingBroken = containsArabic(text) && !isHarfBuzzReady()
  const hbError = getHarfBuzzLoadError()

  return (
    <footer className="relative flex shrink-0 flex-wrap items-center gap-2 sm:gap-3 border-t ui-border ui-chrome px-2 sm:px-4 py-1.5 text-[10px] sm:text-xs ui-muted">
      <button
        type="button"
        className="hover:text-[var(--foreground)]"
        onClick={() => {
          setSnap(getSnapshot())
          setDiagOpen((v) => !v)
        }}
      >
        Status
      </button>
      <span className="tabular-nums">
        {glyphCount} glyphs · {lastRenderMs.toFixed(1)}ms
        {isRendering ? ' · …' : ''}
      </span>
      <span className="tabular-nums">
        Page {Math.max(1, pages.findIndex((p) => p.id === activePageId) + 1)} / {pages.length}
      </span>
      <span
        className="hidden tabular-nums text-stone-400 sm:inline"
        title={getBuildTooltip()}
      >
        {getBuildLabel()}
      </span>
      {shapingBroken && (
        <span className="max-w-[14rem] truncate text-amber-700 sm:max-w-none" title={hbError ?? undefined}>
          Arabic shaping offline
        </span>
      )}
      {animation.playing && (
        <span className="tabular-nums ui-muted-fg">
          Writing… {Math.round(animation.progress * 100)}%
        </span>
      )}
      {saveStatus.status === 'saving' && (
        <span className="flex items-center gap-1 ui-muted" aria-label="Saving">
          <span className="save-dot-1 inline-block h-1 w-1 rounded-full bg-current" />
          <span className="save-dot-2 inline-block h-1 w-1 rounded-full bg-current" />
          <span className="save-dot-3 inline-block h-1 w-1 rounded-full bg-current" />
        </span>
      )}
      {saveStatus.status === 'saved' && (
        <span className="hidden text-[10px] ui-muted sm:inline">Saved</span>
      )}
      {saveStatus.status === 'dirty' && (
        <span className="hidden text-[10px] text-amber-600 sm:inline">Unsaved changes</span>
      )}
      {saveStatus.status === 'error' && (
        <span className="hidden text-[10px] text-red-600 sm:inline" title={saveStatus.message}>Save error</span>
      )}
      <div className="ml-auto flex items-center gap-1 sm:gap-2">
        <span className="tabular-nums hidden xs:inline sm:inline">
          Zoom {Math.round(zoom * 100)}%
        </span>
        <Button type="button" size="sm" variant="ghost" onClick={() => setZoom(0.75)}>
          Fit Page
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="hidden sm:inline-flex"
          onClick={() => setZoom(1.05)}
        >
          Fit Width
        </Button>
      </div>
      {diagOpen && snap && (
        <div className="absolute bottom-full left-2 sm:left-4 z-40 mb-1 w-64 max-w-[calc(100vw-1rem)] rounded-lg border ui-border ui-panel-card p-3 text-[11px] shadow-lg">
          <div className="font-medium">Diagnostics</div>
          <div className="mt-1 space-y-0.5 ui-muted-fg">
            <div title={getBuildTooltip()}>Build: {getBuildLabel()}</div>
            <div>Glyphs: {snap.glyphCount}</div>
            <div>Nodes: {snap.nodeCount}</div>
            <div>HarfBuzz: {isHarfBuzzReady() ? 'ready' : hbError ?? 'not loaded'}</div>
            {snap.timings.map((t) => (
              <div key={t.stage}>
                {t.stage}: {t.ms.toFixed(1)}ms
              </div>
            ))}
          </div>
        </div>
      )}
    </footer>
  )
}
