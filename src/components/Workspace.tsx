'use client'

import '@/lib/plugins/bootstrap'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { MenuBar } from '@/components/shell/MenuBar'
import { SectionNav } from '@/components/shell/SectionNav'
import { StatusBar } from '@/components/shell/StatusBar'
import { Preview } from '@/components/Preview/Preview'
import { ShortcutsHelp } from '@/components/shell/ShortcutsHelp'
import { TemplatePickerModal } from '@/components/shell/TemplatePickerModal'
import { WrdocOpenInput } from '@/components/shell/FileMenu'
import { WorkspaceShell } from '@/components/shell/WorkspaceShell'
import { CompactChrome } from '@/components/shell/CompactChrome'
import { PresentOverlay } from '@/components/shell/PresentOverlay'
import { LayoutSuggestionBanner } from '@/components/shell/LayoutSuggestionBanner'
import { WorkspaceSwitcher } from '@/components/shell/WorkspaceSwitcher'
import { ModeSlotRail } from '@/components/shell/ModeSlotRail'
import { LeftNav } from '@/components/shell/LeftNav'
import { SectionPanel } from '@/components/shell/SectionPanel'
import { useRendererPipeline } from '@/hooks/useRendererPipeline'
import { useEditorStore } from '@/hooks/useEditorStore'
import { useAutosave } from '@/hooks/useAutosave'
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts'
import { useEditorSettings } from '@/hooks/useEditorSettings'
import { preloadHarfBuzz } from '@/lib/typography/HarfBuzz'
import { migrateLocalStorageToIdb } from '@/lib/persistence'
import { getLayoutConfig } from '@/lib/workspace/layoutConfig'
import { orderedNavGroups } from '@/lib/workspace/layoutConfig'

type MobileDrawer = 'none' | 'tools' | 'inspector'

const EDGE_PX = 20

export function Workspace() {
  const { diagnosticsRef } = useRendererPipeline()
  useAutosave()
  useKeyboardShortcuts()
  useEditorSettings()

  const layout = useEditorStore((s) => s.workspaceLayout)
  const setWorkspaceLayout = useEditorStore((s) => s.setWorkspaceLayout)
  const setLayoutSuggestion = useEditorStore((s) => s.setLayoutSuggestion)
  const autoSuggestLayouts = useEditorStore((s) => s.autoSuggestLayouts)
  const activeSection = useEditorStore((s) => s.activeSection)
  const setActiveSection = useEditorStore((s) => s.setActiveSection)
  const setShowTemplatePicker = useEditorStore((s) => s.setShowTemplatePicker)
  const setToolsOpen = useEditorStore((s) => s.setToolsOpen)
  const blockCount = useEditorStore((s) => s.document.blocks.length)
  const isRendering = useEditorStore((s) => s.isRendering)
  const saveStatus = useEditorStore((s) => s.saveStatus)

  const cfg = getLayoutConfig(layout)
  const orderedGroups = orderedNavGroups(cfg.sectionOrder)

  const [drawer, setDrawer] = useState<MobileDrawer>('none')
  const [peekLeft, setPeekLeft] = useState(false)
  const [peekRight, setPeekRight] = useState(false)
  const [liveAnnouncement, setLiveAnnouncement] = useState('')
  const prevRenderingRef = useRef(false)
  const prevSaveStatusRef = useRef(saveStatus)
  const prevBlockCountRef = useRef(blockCount)
  const peekLeftRef = useRef(false)
  const peekRightRef = useRef(false)

  /** Open tools UI without the mobile dimmer on desktop (lg+). */
  function openToolsForViewport() {
    if (typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches) {
      setDrawer('tools')
    } else {
      setDrawer('none')
      setToolsOpen(true)
    }
  }

  useEffect(() => {
    const FIRST_LAUNCH_KEY = 'azura-writer:launched'
    try {
      if (!localStorage.getItem(FIRST_LAUNCH_KEY)) {
        localStorage.setItem(FIRST_LAUNCH_KEY, '1')
        setShowTemplatePicker(true)
        setWorkspaceLayout('setup')
      }
    } catch {
      /* ignore */
    }
  }, [setShowTemplatePicker, setWorkspaceLayout])

  useEffect(() => {
    if (!autoSuggestLayouts) return
    if (blockCount === 0 && layout === 'compose') {
      setLayoutSuggestion('setup')
    }
  }, [autoSuggestLayouts, blockCount, layout, setLayoutSuggestion])

  useEffect(() => {
    const prev = prevBlockCountRef.current
    prevBlockCountRef.current = blockCount
    if (!autoSuggestLayouts) return
    if (prev === 0 && blockCount > 0 && layout === 'setup') {
      setLayoutSuggestion('compose')
    }
  }, [autoSuggestLayouts, blockCount, layout, setLayoutSuggestion])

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
    if (layout === 'present') setDrawer('none')
    else {
      setPeekLeft(false)
      setPeekRight(false)
      peekLeftRef.current = false
      peekRightRef.current = false
    }
  }, [layout])

  useEffect(() => {
    if (layout !== 'present') return
    const onMove = (e: MouseEvent) => {
      const nearLeft = e.clientX <= EDGE_PX
      const nearRight = e.clientX >= window.innerWidth - EDGE_PX
      if (nearLeft && !peekLeftRef.current) {
        peekLeftRef.current = true
        setPeekLeft(true)
      } else if (
        !nearLeft &&
        peekLeftRef.current &&
        e.clientX > 320 &&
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
        e.clientX < window.innerWidth - 300 &&
        !(e.target instanceof Element && e.target.closest('[data-fs-peek="right"]'))
      ) {
        peekRightRef.current = false
        setPeekRight(false)
      }
    }
    window.addEventListener('mousemove', onMove)
    return () => window.removeEventListener('mousemove', onMove)
  }, [layout])

  const center = (
    <div className="relative h-full">
      <Preview />
      <LayoutSuggestionBanner />
    </div>
  )

  const leftRail = <ModeSlotRail slots={cfg.left} sectionOrder={cfg.sectionOrder} />
  const rightRail = <ModeSlotRail slots={cfg.right} sectionOrder={cfg.sectionOrder} />

  let chrome: ReactNode = null
  let chromeSecondary: ReactNode = null

  if (cfg.chrome === 'full') {
    chrome = <MenuBar />
    chromeSecondary = (
      <div className="flex items-center gap-2 border-b ui-border ui-chrome px-2 py-1">
        <div className="min-w-0 flex-1">
          <SectionNav sectionOrder={cfg.sectionOrder} />
        </div>
        <WorkspaceSwitcher compact />
      </div>
    )
  } else if (cfg.chrome === 'compact') {
    chrome = (
      <CompactChrome
        showAdd={layout !== 'setup'}
        sectionOrder={cfg.sectionOrder}
        onSectionSelect={openToolsForViewport}
        onExport={openToolsForViewport}
      />
    )
  }

  const isPresent = layout === 'present'

  // Present peeks: nav + panel side-by-side; right = full structure dock
  const peekLeftContent = (
    <div className="flex h-full min-h-0">
      <LeftNav sectionOrder={cfg.sectionOrder} />
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        <SectionPanel />
      </div>
    </div>
  )
  const peekRightContent = (
    <ModeSlotRail slots={cfg.right} sectionOrder={cfg.sectionOrder} />
  )

  // Mobile: full ordered section set for every non-Present mode
  const mobileTabs = !isPresent ? (
    <nav className="flex shrink-0 flex-col border-t ui-border ui-chrome-deep md:hidden safe-pb">
      <div className="flex items-center justify-between gap-2 px-2 py-1">
        <button
          type="button"
          className="rounded-md px-2 py-1.5 text-[10px] font-medium ui-muted-fg"
          onClick={() => setDrawer(drawer === 'tools' ? 'none' : 'tools')}
        >
          Tools
        </button>
        <button
          type="button"
          className="rounded-md px-2 py-1.5 text-[10px] font-medium ui-muted-fg"
          onClick={() => setDrawer(drawer === 'inspector' ? 'none' : 'inspector')}
        >
          Inspect
        </button>
        <WorkspaceSwitcher compact />
      </div>
      <div className="flex items-stretch gap-0.5 overflow-x-auto px-1 pb-1">
        {orderedGroups.flatMap((g) =>
          g.items.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`shrink-0 rounded-md px-2 py-1 text-[10px] font-medium ${
                activeSection === item.id ? 'ui-accent' : 'ui-muted-fg'
              }`}
              onClick={() => {
                setActiveSection(item.id)
                openToolsForViewport()
              }}
            >
              {item.label}
            </button>
          )),
        )}
      </div>
    </nav>
  ) : null

  const toolsDrawerContent = (
    <div className="flex h-full min-h-0">
      <LeftNav sectionOrder={cfg.sectionOrder} />
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        <SectionPanel />
      </div>
    </div>
  )

  return (
    <WorkspaceShell
      layout={layout}
      chrome={chrome}
      chromeSecondary={chromeSecondary}
      left={isPresent ? undefined : leftRail}
      leftTitle={cfg.leftTitle}
      center={center}
      right={isPresent ? undefined : rightRail}
      rightTitle={cfg.rightTitle}
      bottom={<StatusBar getSnapshot={() => diagnosticsRef.current} />}
      mobileTabs={mobileTabs}
      peekLeft={peekLeftContent}
      peekRight={peekRightContent}
      presentOverlay={<PresentOverlay />}
      drawer={drawer}
      setDrawer={setDrawer}
      peekLeftOpen={peekLeft}
      peekRightOpen={peekRight}
      setPeekLeftOpen={(v) => {
        peekLeftRef.current = v
        setPeekLeft(v)
      }}
      setPeekRightOpen={(v) => {
        peekRightRef.current = v
        setPeekRight(v)
      }}
      liveAnnouncement={liveAnnouncement}
      modals={
        <>
          <WrdocOpenInput />
          <ShortcutsHelp />
          <TemplatePickerModal />
        </>
      }
      toolsDrawerContent={toolsDrawerContent}
      inspectorDrawerContent={rightRail}
    />
  )
}
