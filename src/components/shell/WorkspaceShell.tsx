'use client'

import type { ReactNode } from 'react'
import { PanelLeft, PanelRight, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useEditorStore } from '@/hooks/useEditorStore'
import type { WorkspaceLayoutId } from '@/lib/workspace/layout'

type MobileDrawer = 'none' | 'tools' | 'inspector'

export type WorkspaceShellProps = {
  layout: WorkspaceLayoutId
  chrome?: ReactNode
  /** Second chrome row (e.g. SectionNav) — omitted in Compose/Setup/Calligraphy compact modes. */
  chromeSecondary?: ReactNode
  left?: ReactNode
  leftTitle?: string
  center: ReactNode
  right?: ReactNode
  rightTitle?: string
  bottom?: ReactNode
  /** Mobile bottom tabs */
  mobileTabs?: ReactNode
  /** Present-mode edge peeks */
  peekLeft?: ReactNode
  peekRight?: ReactNode
  presentOverlay?: ReactNode
  drawer: MobileDrawer
  setDrawer: (d: MobileDrawer) => void
  peekLeftOpen: boolean
  peekRightOpen: boolean
  setPeekLeftOpen: (v: boolean) => void
  setPeekRightOpen: (v: boolean) => void
  liveAnnouncement?: string
  modals?: ReactNode
  /** Optional mobile tools drawer body (defaults to `left`). */
  toolsDrawerContent?: ReactNode
  /** Optional mobile inspector drawer body (defaults to `right`). */
  inspectorDrawerContent?: ReactNode
}

/**
 * Slot-based studio shell. Modes fill chrome/left/center/right/bottom;
 * responsive drawers reuse the same slot content.
 */
export function WorkspaceShell({
  layout,
  chrome,
  chromeSecondary,
  left,
  leftTitle = 'Tools',
  center,
  right,
  rightTitle = 'Inspector',
  bottom,
  mobileTabs,
  peekLeft,
  peekRight,
  presentOverlay,
  drawer,
  setDrawer,
  peekLeftOpen,
  peekRightOpen,
  setPeekLeftOpen,
  setPeekRightOpen,
  liveAnnouncement = '',
  modals,
  toolsDrawerContent,
  inspectorDrawerContent,
}: WorkspaceShellProps) {
  const toolsOpen = useEditorStore((s) => s.toolsOpen)
  const setToolsOpen = useEditorStore((s) => s.setToolsOpen)
  const isPresent = layout === 'present'
  const showLeftDesktop = Boolean(left) && toolsOpen && !isPresent
  const showRightDesktop = Boolean(right) && !isPresent
  const toolsBody = toolsDrawerContent ?? left
  const inspectorBody = inspectorDrawerContent ?? right

  return (
    <div className="flex h-dvh flex-col overflow-hidden ui-app">
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {liveAnnouncement}
      </div>
      {modals}

      {!isPresent && chrome}
      {!isPresent && chromeSecondary}

      <div className="relative flex min-h-0 flex-1">
        {showLeftDesktop && (
          <aside className="hidden lg:flex w-[220px] xl:w-[260px] shrink-0 flex-col border-r ui-border ui-chrome">
            <div className="flex items-center justify-between border-b ui-border px-3 py-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider ui-muted">
                {leftTitle}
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
            <div className="min-h-0 flex-1 overflow-y-auto p-3">{left}</div>
          </aside>
        )}

        <main className="relative flex min-h-0 min-w-0 flex-1 flex-col ui-canvas-desk">
          {!isPresent && (
            <div className="pointer-events-none absolute left-2 top-2 z-30 flex gap-1">
              {left && !toolsOpen && (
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
              {left && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="pointer-events-auto shadow-md lg:hidden"
                  onClick={() => setDrawer(drawer === 'tools' ? 'none' : 'tools')}
                  aria-label="Toggle tools panel"
                  aria-expanded={drawer === 'tools'}
                  title="Tools"
                >
                  <PanelLeft className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Tools</span>
                </Button>
              )}
            </div>
          )}
          {!isPresent && right && (
            <div className="pointer-events-none absolute right-2 top-2 z-30 flex gap-1 xl:hidden">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="pointer-events-auto shadow-md"
                onClick={() => setDrawer(drawer === 'inspector' ? 'none' : 'inspector')}
                aria-label="Toggle right panel"
                aria-expanded={drawer === 'inspector'}
                title="Inspect"
              >
                <PanelRight className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Inspect</span>
              </Button>
            </div>
          )}

          <div className="min-h-0 flex-1">{center}</div>
          {isPresent && presentOverlay}
        </main>

        {showRightDesktop && (
          <aside className="hidden xl:flex w-[270px] shrink-0 flex-col border-l ui-border ui-chrome overflow-y-auto">
            {right}
          </aside>
        )}

        {!isPresent && drawer === 'tools' && (
          <button
            type="button"
            className="absolute inset-0 z-40 bg-black/35 lg:hidden"
            aria-label="Close panel"
            onClick={() => setDrawer('none')}
          />
        )}
        {!isPresent && drawer === 'inspector' && (
          <button
            type="button"
            className="absolute inset-0 z-40 bg-black/35 xl:hidden"
            aria-label="Close panel"
            onClick={() => setDrawer('none')}
          />
        )}

        {!isPresent && drawer === 'tools' && toolsBody && (
          <div className="absolute inset-y-0 left-0 z-50 flex w-[min(100vw-2.5rem,420px)] max-w-full shadow-2xl lg:hidden">
            <aside className="flex min-w-0 flex-1 flex-col ui-chrome border-r ui-border">
              <div className="flex items-center justify-between border-b ui-border px-3 py-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider ui-muted">
                  {leftTitle}
                </span>
                <Button type="button" size="sm" variant="ghost" onClick={() => setDrawer('none')}>
                  <X className="h-4 w-4" />
                </Button>
              </div>
              <div className="min-h-0 flex-1 overflow-hidden">{toolsBody}</div>
            </aside>
          </div>
        )}

        {!isPresent && drawer === 'inspector' && inspectorBody && (
          <div className="absolute inset-y-0 right-0 z-50 flex w-[min(100vw-2.5rem,300px)] max-w-full shadow-2xl xl:hidden">
            <div className="flex w-full flex-col border-l ui-border ui-chrome">
              <div className="flex items-center justify-between border-b ui-border px-3 py-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider ui-muted">
                  {rightTitle}
                </span>
                <Button type="button" size="sm" variant="ghost" onClick={() => setDrawer('none')}>
                  <X className="h-4 w-4" />
                </Button>
              </div>
              <div className="min-h-0 flex-1 overflow-hidden">{inspectorBody}</div>
            </div>
          </div>
        )}
      </div>

      {!isPresent && mobileTabs}
      {!isPresent && bottom}

      {isPresent && (
        <PresentPeeks
          peekLeft={peekLeft}
          peekRight={peekRight}
          peekLeftOpen={peekLeftOpen}
          peekRightOpen={peekRightOpen}
          setPeekLeftOpen={setPeekLeftOpen}
          setPeekRightOpen={setPeekRightOpen}
          leftTitle={leftTitle}
          rightTitle={rightTitle}
        />
      )}
    </div>
  )
}

function PresentPeeks({
  peekLeft,
  peekRight,
  peekLeftOpen,
  peekRightOpen,
  setPeekLeftOpen,
  setPeekRightOpen,
  leftTitle,
  rightTitle,
}: {
  peekLeft?: ReactNode
  peekRight?: ReactNode
  peekLeftOpen: boolean
  peekRightOpen: boolean
  setPeekLeftOpen: (v: boolean) => void
  setPeekRightOpen: (v: boolean) => void
  leftTitle: string
  rightTitle: string
}) {
  return (
    <>
      {peekLeft && (
        <aside
          data-fs-peek="left"
          className={`fixed inset-y-0 left-0 z-[65] flex w-[min(100vw-2.5rem,380px)] flex-col border-r ui-border ui-chrome shadow-2xl transition-transform duration-200 ${
            peekLeftOpen ? 'translate-x-0 pointer-events-auto' : '-translate-x-full pointer-events-none'
          }`}
          onMouseEnter={() => setPeekLeftOpen(true)}
          onMouseLeave={() => setPeekLeftOpen(false)}
        >
          <div className="flex items-center justify-between border-b ui-border px-3 py-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider ui-muted">
              {leftTitle}
            </span>
            <button
              type="button"
              className="rounded p-0.5 hover:bg-[var(--panel-muted)] ui-muted"
              onClick={() => setPeekLeftOpen(false)}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-hidden p-0">{peekLeft}</div>
        </aside>
      )}
      {peekRight && (
        <aside
          data-fs-peek="right"
          className={`fixed inset-y-0 right-0 z-[65] flex w-[min(100vw-2.5rem,280px)] flex-col border-l ui-border ui-chrome shadow-2xl transition-transform duration-200 ${
            peekRightOpen ? 'translate-x-0 pointer-events-auto' : 'translate-x-full pointer-events-none'
          }`}
          onMouseEnter={() => setPeekRightOpen(true)}
          onMouseLeave={() => setPeekRightOpen(false)}
        >
          <div className="flex items-center justify-between border-b ui-border px-3 py-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider ui-muted">
              {rightTitle}
            </span>
            <button
              type="button"
              className="rounded p-0.5 hover:bg-[var(--panel-muted)] ui-muted"
              onClick={() => setPeekRightOpen(false)}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-hidden">{peekRight}</div>
        </aside>
      )}
      {peekLeft && !peekLeftOpen && (
        <div
          className="fixed inset-y-0 left-0 z-[66] flex w-3 cursor-pointer items-center justify-center"
          onMouseEnter={() => setPeekLeftOpen(true)}
          role="button"
          tabIndex={0}
          aria-label="Show tools"
          onClick={() => setPeekLeftOpen(true)}
        >
          <span className="h-16 w-1 rounded-full bg-stone-400/70" />
        </div>
      )}
      {peekRight && !peekRightOpen && (
        <div
          className="fixed inset-y-0 right-0 z-[66] flex w-3 cursor-pointer items-center justify-center"
          onMouseEnter={() => setPeekRightOpen(true)}
          role="button"
          tabIndex={0}
          aria-label="Show inspector"
          onClick={() => setPeekRightOpen(true)}
        >
          <span className="h-16 w-1 rounded-full bg-stone-400/70" />
        </div>
      )}
    </>
  )
}
