'use client'

import { useEditorStore } from '@/hooks/useEditorStore'
import { Button } from '@/components/ui/button'
import { Download, Play, Square, ChevronLeft, ChevronRight, X } from 'lucide-react'

/** Present mode floating chrome — review / animation / export. */
export function PresentOverlay() {
  const zoom = useEditorStore((s) => s.zoom)
  const setZoom = useEditorStore((s) => s.setZoom)
  const animation = useEditorStore((s) => s.animation)
  const setAnimation = useEditorStore((s) => s.setAnimation)
  const setWorkspaceLayout = useEditorStore((s) => s.setWorkspaceLayout)
  const lastNonPresent = useEditorStore((s) => s.lastNonPresentLayout)
  const setActiveSection = useEditorStore((s) => s.setActiveSection)
  const doc = useEditorStore((s) => s.document)
  const setActivePage = useEditorStore((s) => s.setActivePage)

  const pageIndex = doc.pages.findIndex((p) => p.id === doc.activePageId)

  function exit() {
    setWorkspaceLayout(lastNonPresent === 'present' ? 'compose' : lastNonPresent)
  }

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-4 z-40 flex justify-center px-3">
      <div className="pointer-events-auto flex flex-wrap items-center gap-1 rounded-xl border ui-border ui-panel-card px-2 py-1.5 shadow-xl">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="text-xs tabular-nums"
          onClick={() => setZoom(Math.max(0.35, zoom - 0.1))}
        >
          −
        </Button>
        <span className="min-w-[3rem] text-center text-xs tabular-nums ui-muted">
          {Math.round(zoom * 100)}%
        </span>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="text-xs"
          onClick={() => setZoom(Math.min(1.6, zoom + 0.1))}
        >
          +
        </Button>
        <div className="mx-1 h-5 w-px bg-[var(--border-strong)]" />
        <Button
          type="button"
          size="sm"
          variant="ghost"
          aria-label={animation.playing ? 'Stop' : 'Play writing'}
          onClick={() =>
            setAnimation({
              playing: !animation.playing,
              progress: animation.playing ? 1 : 0,
            })
          }
        >
          {animation.playing ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={pageIndex <= 0}
          aria-label="Previous page"
          onClick={() => {
            const prev = doc.pages[pageIndex - 1]
            if (prev) setActivePage(prev.id)
          }}
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </Button>
        <span className="text-[10px] tabular-nums ui-muted">
          {pageIndex + 1}/{doc.pages.length}
        </span>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={pageIndex >= doc.pages.length - 1}
          aria-label="Next page"
          onClick={() => {
            const next = doc.pages[pageIndex + 1]
            if (next) setActivePage(next.id)
          }}
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </Button>
        <div className="mx-1 h-5 w-px bg-[var(--border-strong)]" />
        <Button
          type="button"
          size="sm"
          variant="secondary"
          className="gap-1 text-xs"
          onClick={() => {
            exit()
            setActiveSection('export')
            setWorkspaceLayout('studio')
          }}
        >
          <Download className="h-3.5 w-3.5" />
          Export
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={exit} aria-label="Exit present">
          <X className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  )
}
