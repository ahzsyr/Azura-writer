'use client'

import '@/lib/plugins/bootstrap'
import { useEffect, useRef, useState } from 'react'
import { PanelLeft, PanelRight, X } from 'lucide-react'
import { MenuBar } from '@/components/shell/MenuBar'
import { SectionNav } from '@/components/shell/SectionNav'
import { LeftNav } from '@/components/shell/LeftNav'
import { SectionPanel } from '@/components/shell/SectionPanel'
import { RightDock } from '@/components/shell/RightDock'
import { StatusBar } from '@/components/shell/StatusBar'
import { Preview } from '@/components/Preview/Preview'
import { ShortcutsHelp } from '@/components/shell/ShortcutsHelp'
import { TemplatePickerModal } from '@/components/shell/TemplatePickerModal'
import { useRendererPipeline } from '@/hooks/useRendererPipeline'
import { useEditorStore } from '@/hooks/useEditorStore'
import { useAutosave } from '@/hooks/useAutosave'
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts'
import { useEditorSettings } from '@/hooks/useEditorSettings'
import { Button } from '@/components/ui/button'
import { preloadHarfBuzz } from '@/lib/typography/HarfBuzz'
import { NAV_GROUPS } from '@/components/shell/navGroups'
import { migrateLocalStorageToIdb } from '@/lib/persistence'

type MobileDrawer = 'none' | 'tools' | 'inspector'

const EDGE_PX = 20

export function Workspace() {
  const { diagnosticsRef } = useRendererPipeline()
  useAutosave()
  useKeyboardShortcuts()
  useEditorSettings()
  const canvasFullscreen = useEditorStore((s) => s.canvasFullscreen)
  const [drawer, setDrawer] = useState<MobileDrawer>('none')
  const [peekLeft, setPeekLeft] = useState(false)
  const [peekRight, setPeekRight] = useState(false)
  // Left tool panel collapse — persisted to localStorage
  const [toolsOpen, setToolsOpenRaw] = useState(() => {
    try {
      return localStorage.getItem('azura:shell:tools-open') !== 'false'
    } catch {
      return true
    }
  })
  function setToolsOpen(v: boolean) {
    setToolsOpenRaw(v)
    try { localStorage.setItem('azura:shell:tools-open', String(v)) } catch { /* ignore */ }
  }
  const activeSection = useEditorStore((s) => s.activeSection)
  const setActiveSection = useEditorStore((s) => s.setActiveSection)
  const setShowTemplatePicker = useEditorStore((s) => s.setShowTemplatePicker)

  const isRendering = useEditorStore((s) => s.isRendering)
  const saveStatus = useEditorStore((s) => s.saveStatus)
  const [liveAnnouncement, setLiveAnnouncement] = useState('')
  const prevRenderingRef = useRef(false)
  const prevSaveStatusRef = useRef(saveStatus)
  const peekLeftRef = useRef(false)
  const peekRightRef = useRef(false)

  // Show template picker on first launch
  useEffect(() => {
    const FIRST_LAUNCH_KEY = 'azura-writer:launched'
    try {
      if (!localStorage.getItem(FIRST_LAUNCH_KEY)) {
        localStorage.setItem(FIRST_LAUNCH_KEY, '1')
        setShowTemplatePicker(true)
      }
    } catch {
      // ignore
    }
  }, [setShowTemplatePicker])

  useEffect(() => {
    const wasRendering = prevRenderingRef.current
    prevRenderingRef.current = isRendering
    const prevSave = prevSaveStatusRef.current
    prevSaveStatusRef.current = saveStatus

    if (isRendering && !wasRendering) setLiveAnnouncement('Rendering…')
    else if (!isRendering && wasRendering) setLiveAnnouncement('')
    if (prevSave.status === 'saving' && saveStatus.status === 'saved') setLiveAnnouncement('Saved')
  }, [isRendering, saveStatus])

  useEffect(() => {
    void preloadHarfBuzz()
    void migrateLocalStorageToIdb()
  }, [])

  useEffect(() => {
    if (canvasFullscreen) setDrawer('none')
    else {
      setPeekLeft(false)
      setPeekRight(false)
      peekLeftRef.current = false
      peekRightRef.current = false
    }
  }, [canvasFullscreen])

  // Edge-hover reveal for left/right panels while in fullscreen
  useEffect(() => {
    if (!canvasFullscreen) return

    const onMove = (e: MouseEvent) => {
      const nearLeft = e.clientX <= EDGE_PX
      const nearRight = e.clientX >= window.innerWidth - EDGE_PX
      if (nearLeft && !peekLeftRef.current) {
        peekLeftRef.current = true
        setPeekLeft(true)
      } else if (
        !nearLeft &&
        peekLeftRef.current &&
        e.clientX > 260 &&
        !(e.target instanceof Element && e.target.closest('[data-fs-peek="left"]'))
      ) {
        peekLeftRef.current = false
        setPeekLeft(false)
      }
      if (nearRight && !peekRightRef.current) {
        peekRightRef.current = true
        setPeekRight(true)
      } else if (
        !nearRight &&
        peekRightRef.current &&
        e.clientX < window.innerWidth - 290 &&
        !(e.target instanceof Element && e.target.closest('[data-fs-peek="right"]'))
      ) {
        peekRightRef.current = false
        setPeekRight(false)
      }
    }

    window.addEventListener('mousemove', onMove)
    return () => window.removeEventListener('mousemove', onMove)
  }, [canvasFullscreen])

  return (
    <div className="flex h-dvh flex-col overflow-hidden ui-app">
      {/* Accessibility live region */}
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {liveAnnouncement}
      </div>

      <ShortcutsHelp />
      <TemplatePickerModal />

      {!canvasFullscreen && (
        <>
          {/* Row 1: Menu Bar */}
          <MenuBar />
          {/* Row 2: Section nav + style chips */}
          <SectionNav />
        </>
      )}

      {/* Main content row */}
      <div className="relative flex min-h-0 flex-1">

        {/* Left tool panel (desktop lg+) */}
        {!canvasFullscreen && toolsOpen && (
          <aside className="hidden lg:flex w-[220px] xl:w-[240px] shrink-0 flex-col border-r ui-border ui-chrome">
            <div className="flex items-center justify-between border-b ui-border px-3 py-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider ui-muted">
                {activeSection}
              </span>
              <button
                type="button"
                className="rounded p-0.5 hover:bg-[var(--panel-muted)] ui-muted"
                onClick={() => setToolsOpen(false)}
                title="Collapse tools"
                aria-label="Collapse tools"
              >
                <PanelLeft className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              <SectionPanel />
            </div>
          </aside>
        )}

        {/* Canvas area */}
        <main className="relative flex min-h-0 min-w-0 flex-1 flex-col ui-canvas-desk">
          {!canvasFullscreen && (
            <div className="pointer-events-none absolute left-2 top-2 z-30 flex gap-1">
              {/* Toggle left panel (desktop) */}
              {!toolsOpen && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="pointer-events-auto shadow-md hidden lg:flex"
                  onClick={() => setToolsOpen(true)}
                  title="Expand tools"
                  aria-label="Expand tools"
                >
                  <PanelLeft className="h-3.5 w-3.5" />
                </Button>
              )}
              {/* Open tools drawer (mobile) */}
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="pointer-events-auto shadow-md lg:hidden"
                onClick={() => setDrawer((d) => (d === 'tools' ? 'none' : 'tools'))}
                aria-label="Toggle tools panel"
                aria-expanded={drawer === 'tools'}
                aria-controls="tools-drawer"
                title="Tools"
              >
                <PanelLeft className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Tools</span>
              </Button>
            </div>
          )}
          {!canvasFullscreen && (
            <div className="pointer-events-none absolute right-2 top-2 z-30 flex gap-1 xl:hidden">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="pointer-events-auto shadow-md"
                onClick={() => setDrawer((d) => (d === 'inspector' ? 'none' : 'inspector'))}
                aria-label="Toggle right panel"
                aria-expanded={drawer === 'inspector'}
                aria-controls="inspector-drawer"
                title="Inspect"
              >
                <PanelRight className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Inspect</span>
              </Button>
            </div>
          )}

          {/* Canvas */}
          <div className="min-h-0 flex-1">
            <Preview />
          </div>
        </main>

        {/* Right dock (desktop xl+) */}
        {!canvasFullscreen && <RightDock />}

        {/* Mobile/tablet scrim */}
        {!canvasFullscreen && drawer !== 'none' && (
          <button
            type="button"
            className="absolute inset-0 z-40 bg-black/35"
            aria-label="Close panel"
            onClick={() => setDrawer('none')}
          />
        )}

        {/* Mobile tools drawer */}
        {!canvasFullscreen && drawer === 'tools' && (
          <div
            id="tools-drawer"
            className="absolute inset-y-0 left-0 z-50 flex w-[min(100vw-2.5rem,380px)] max-w-full shadow-2xl lg:hidden"
          >
            <LeftNav />
            <aside className="flex min-w-0 flex-1 flex-col ui-chrome border-r ui-border">
              <div className="flex items-center justify-between border-b ui-border px-3 py-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider ui-muted">
                  Tools
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setDrawer('none')}
                  aria-label="Close tools"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto p-3">
                <SectionPanel />
              </div>
            </aside>
          </div>
        )}

        {/* Mobile inspector / right dock drawer */}
        {!canvasFullscreen && drawer === 'inspector' && (
          <div
            id="inspector-drawer"
            className="absolute inset-y-0 right-0 z-50 flex w-[min(100vw-2.5rem,300px)] max-w-full shadow-2xl xl:hidden"
          >
            <div className="flex w-full flex-col border-l ui-border ui-chrome">
              <div className="flex items-center justify-between border-b ui-border px-3 py-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider ui-muted">
                  Pages · Layers · Inspector
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setDrawer('none')}
                  aria-label="Close panel"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
              <div className="min-h-0 flex-1 overflow-hidden">
                <RightDock embedded />
              </div>
            </div>
          </div>
        )}
      </div>

      {!canvasFullscreen && (
        <>
          {/* Mobile bottom section tabs */}
          <nav className="flex shrink-0 items-stretch justify-around gap-0.5 border-t ui-border ui-chrome-deep px-0.5 py-1 md:hidden safe-pb">
            {NAV_GROUPS.flatMap((g) => g.items)
              .filter((item) =>
                ['book', 'elements', 'text', 'view', 'font', 'export'].includes(item.id),
              )
              .map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`min-w-0 flex-1 rounded-md px-0.5 py-1.5 text-[10px] font-medium ${
                    activeSection === item.id ? 'ui-accent' : 'ui-muted-fg'
                  }`}
                  onClick={() => {
                    setActiveSection(item.id)
                    setDrawer('tools')
                  }}
                >
                  {item.label}
                </button>
              ))}
          </nav>
          <StatusBar getSnapshot={() => diagnosticsRef.current} />
        </>
      )}

      {/* Fullscreen: edge-hover left/right tool panels (above fixed canvas) */}
      {canvasFullscreen && (
        <>
          <aside
            data-fs-peek="left"
            className={`fixed inset-y-0 left-0 z-[65] flex w-[min(100vw-2.5rem,240px)] flex-col border-r ui-border ui-chrome shadow-2xl transition-transform duration-200 ${
              peekLeft ? 'translate-x-0 pointer-events-auto' : '-translate-x-full pointer-events-none'
            }`}
            onMouseEnter={() => {
              peekLeftRef.current = true
              setPeekLeft(true)
            }}
            onMouseLeave={() => {
              peekLeftRef.current = false
              setPeekLeft(false)
            }}
          >
            <div className="flex items-center justify-between border-b ui-border px-3 py-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider ui-muted">
                {activeSection}
              </span>
              <button
                type="button"
                className="rounded p-0.5 hover:bg-[var(--panel-muted)] ui-muted"
                onClick={() => {
                  peekLeftRef.current = false
                  setPeekLeft(false)
                }}
                title="Hide tools"
                aria-label="Hide tools"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              <SectionPanel />
            </div>
          </aside>

          <aside
            data-fs-peek="right"
            className={`fixed inset-y-0 right-0 z-[65] flex w-[min(100vw-2.5rem,280px)] flex-col border-l ui-border ui-chrome shadow-2xl transition-transform duration-200 ${
              peekRight ? 'translate-x-0 pointer-events-auto' : 'translate-x-full pointer-events-none'
            }`}
            onMouseEnter={() => {
              peekRightRef.current = true
              setPeekRight(true)
            }}
            onMouseLeave={() => {
              peekRightRef.current = false
              setPeekRight(false)
            }}
          >
            <div className="flex items-center justify-between border-b ui-border px-3 py-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider ui-muted">
                Pages · Layers · Inspector
              </span>
              <button
                type="button"
                className="rounded p-0.5 hover:bg-[var(--panel-muted)] ui-muted"
                onClick={() => {
                  peekRightRef.current = false
                  setPeekRight(false)
                }}
                title="Hide panel"
                aria-label="Hide panel"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-hidden">
              <RightDock embedded />
            </div>
          </aside>

          {/* Visible edge cues when panels are tucked away */}
          {!peekLeft && (
            <div
              className="fixed inset-y-0 left-0 z-[66] flex w-3 cursor-pointer items-center justify-center"
              onMouseEnter={() => {
                peekLeftRef.current = true
                setPeekLeft(true)
              }}
              title="Show tools"
              aria-label="Show tools panel"
              role="button"
              tabIndex={0}
              onClick={() => {
                peekLeftRef.current = true
                setPeekLeft(true)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  peekLeftRef.current = true
                  setPeekLeft(true)
                }
              }}
            >
              <span className="h-16 w-1 rounded-full bg-stone-400/70" />
            </div>
          )}
          {!peekRight && (
            <div
              className="fixed inset-y-0 right-0 z-[66] flex w-3 cursor-pointer items-center justify-center"
              onMouseEnter={() => {
                peekRightRef.current = true
                setPeekRight(true)
              }}
              title="Show inspector"
              aria-label="Show inspector panel"
              role="button"
              tabIndex={0}
              onClick={() => {
                peekRightRef.current = true
                setPeekRight(true)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  peekRightRef.current = true
                  setPeekRight(true)
                }
              }}
            >
              <span className="h-16 w-1 rounded-full bg-stone-400/70" />
            </div>
          )}
        </>
      )}
    </div>
  )
}
