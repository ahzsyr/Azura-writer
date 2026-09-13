'use client'

import { AddElementMenu } from '@/components/shell/ComposeLeftRail'
import { CalligraphyLeftRail } from '@/components/shell/CalligraphyLeftRail'
import { SetupLeftRail } from '@/components/shell/SetupLeftRail'
import { SectionPanel } from '@/components/shell/SectionPanel'
import { PageThumbnails } from '@/components/shell/PageThumbnails'
import { LayersPanel } from '@/components/shell/LayersPanel'
import { Inspector } from '@/components/shell/Inspector'
import { LeftNav } from '@/components/shell/LeftNav'
import { CollapsiblePanel } from '@/components/shell/CollapsiblePanel'
import { FileStack, Layers, SlidersHorizontal } from 'lucide-react'
import type { WorkspaceSlotId } from '@/lib/workspace/layoutConfig'
import type { NavSection } from '@/hooks/slices/types'

/** Renders mode left/right slot lists from shared components (full Studio capability). */
export function ModeSlotRail({
  slots,
  sectionOrder,
}: {
  slots: WorkspaceSlotId[]
  sectionOrder?: NavSection[]
}) {
  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      {slots.map((slot) => (
        <SlotBlock key={slot} slot={slot} sectionOrder={sectionOrder} />
      ))}
    </div>
  )
}

function SlotBlock({
  slot,
  sectionOrder,
}: {
  slot: WorkspaceSlotId
  sectionOrder?: NavSection[]
}) {
  switch (slot) {
    case 'add':
      return <AddElementMenu />
    case 'guidedSetup':
      return (
        <div className="shrink-0 border-b ui-border pb-3">
          <SetupLeftRail />
        </div>
      )
    case 'calligraphyFocus':
      return (
        <div className="shrink-0 border-b ui-border pb-3">
          <CalligraphyLeftRail />
        </div>
      )
    case 'pages':
      return (
        <CollapsiblePanel
          title="Pages"
          storageKey="azura:slot:pages"
          defaultOpen={true}
          aside={<FileStack className="h-3 w-3 ui-muted" />}
        >
          <PageThumbnails orientation="vertical" />
        </CollapsiblePanel>
      )
    case 'layers':
      return (
        <CollapsiblePanel
          title="Layers"
          storageKey="azura:slot:layers"
          defaultOpen={true}
          aside={<Layers className="h-3 w-3 ui-muted" />}
        >
          <LayersPanel />
        </CollapsiblePanel>
      )
    case 'inspector':
      return (
        <CollapsiblePanel
          title="Inspector"
          storageKey="azura:slot:inspector"
          defaultOpen={true}
          aside={<SlidersHorizontal className="h-3 w-3 ui-muted" />}
        >
          <Inspector embedded />
        </CollapsiblePanel>
      )
    case 'leftNav':
      return (
        <div className="shrink-0">
          <LeftNav sectionOrder={sectionOrder} className="w-full border-0 sm:w-full" />
        </div>
      )
    case 'sectionPanel':
      return (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <SectionPanel />
        </div>
      )
    default:
      return null
  }
}
