'use client'

import { useEditorStore } from '@/hooks/useEditorStore'
import { Button } from '@/components/ui/button'
import { WorkspaceSwitcher } from '@/components/shell/WorkspaceSwitcher'
import { AddElementMenu } from '@/components/shell/ComposeLeftRail'
import { SectionNav } from '@/components/shell/SectionNav'
import { Undo2, Redo2, Download } from 'lucide-react'
import { ThemeSelector } from '@/components/shell/ThemeSelector'
import { FileMenu } from '@/components/shell/FileMenu'
import type { NavSection } from '@/hooks/slices/types'

/** Compact chrome — canvas-first actions + full ordered SectionNav (Studio parity). */
export function CompactChrome({
  showAdd = true,
  sectionOrder,
  onExport,
  onSectionSelect,
}: {
  showAdd?: boolean
  sectionOrder?: NavSection[]
  onExport?: () => void
  onSectionSelect?: () => void
}) {
  const undo = useEditorStore((s) => s.undo)
  const redo = useEditorStore((s) => s.redo)
  const setActiveSection = useEditorStore((s) => s.setActiveSection)
  const docName = useEditorStore((s) => s.document.docName)

  return (
    <header className="flex shrink-0 flex-col border-b ui-border ui-chrome">
      <div className="flex flex-wrap items-center gap-2 px-2 py-1.5">
        <span className="truncate text-sm font-semibold tracking-tight ui-fg max-w-[10rem]">
          {docName.replace(/\.wrdoc$/i, '') || 'AZURA'}
        </span>
        <div className="hidden h-5 w-px bg-[var(--border-strong)] sm:block" />
        <FileMenu />
        {showAdd && <AddElementMenu className="w-auto" />}
        <Button type="button" size="sm" variant="ghost" onClick={undo} aria-label="Undo">
          <Undo2 className="h-3.5 w-3.5" />
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={redo} aria-label="Redo">
          <Redo2 className="h-3.5 w-3.5" />
        </Button>
        <WorkspaceSwitcher compact />
        <div className="ml-auto flex items-center gap-1">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="gap-1 text-xs"
            onClick={() => {
              setActiveSection('export')
              onExport?.()
            }}
          >
            <Download className="h-3.5 w-3.5" />
            Export
          </Button>
          <ThemeSelector />
        </div>
      </div>
      <SectionNav
        compact
        sectionOrder={sectionOrder}
        onSelect={() => {
          onSectionSelect?.()
        }}
      />
    </header>
  )
}
