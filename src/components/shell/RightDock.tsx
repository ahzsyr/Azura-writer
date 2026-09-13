'use client'

import { PageThumbnails } from '@/components/shell/PageThumbnails'
import { LayersPanel } from '@/components/shell/LayersPanel'
import { Inspector } from '@/components/shell/Inspector'
import { CollapsiblePanel } from '@/components/shell/CollapsiblePanel'
import { FileStack, Layers, SlidersHorizontal } from 'lucide-react'

interface Props {
  embedded?: boolean
  /** Compose / Calligraphy: Inspector only (Pages/Layers live elsewhere). */
  variant?: 'full' | 'inspector'
}

export function RightDock({ embedded = false, variant = 'full' }: Props) {
  const shell = embedded
    ? 'flex h-full min-h-0 w-full flex-col ui-chrome overflow-y-auto'
    : 'flex h-full min-h-0 w-full flex-col ui-chrome overflow-y-auto'

  if (variant === 'inspector') {
    return (
      <div className={shell}>
        <div className="flex min-h-0 flex-1 flex-col">
          <CollapsiblePanel
            title="Inspector"
            storageKey="azura:dock:inspector"
            defaultOpen={true}
            className="px-2 py-2"
            aside={<SlidersHorizontal className="h-3 w-3 ui-muted" />}
          >
            <Inspector embedded />
          </CollapsiblePanel>
        </div>
      </div>
    )
  }

  return (
    <div className={shell}>
      <div className="shrink-0 border-b ui-border px-2 py-2">
        <CollapsiblePanel
          title="Pages"
          storageKey="azura:dock:pages"
          defaultOpen={true}
          aside={<FileStack className="h-3 w-3 ui-muted" />}
        >
          <PageThumbnails orientation="vertical" />
        </CollapsiblePanel>
      </div>

      <div className="shrink-0 border-b ui-border px-2 py-2">
        <CollapsiblePanel
          title="Layers"
          storageKey="azura:dock:layers"
          defaultOpen={true}
          aside={<Layers className="h-3 w-3 ui-muted" />}
        >
          <LayersPanel />
        </CollapsiblePanel>
      </div>

      <div className="flex min-h-0 flex-1 flex-col">
        <CollapsiblePanel
          title="Inspector"
          storageKey="azura:dock:inspector"
          defaultOpen={true}
          className="px-2 py-2"
          aside={<SlidersHorizontal className="h-3 w-3 ui-muted" />}
        >
          <Inspector embedded />
        </CollapsiblePanel>
      </div>
    </div>
  )
}
