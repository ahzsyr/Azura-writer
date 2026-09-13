'use client'

import { useState } from 'react'
import { useEditorStore } from '@/hooks/useEditorStore'
import { Button } from '@/components/ui/button'
import { CollapsiblePanel } from '@/components/shell/CollapsiblePanel'
import { PageThumbnails } from '@/components/shell/PageThumbnails'
import { LayersPanel } from '@/components/shell/LayersPanel'
import { FileStack, Layers, Plus } from 'lucide-react'

/** Shared + Add menu used by Compose chrome and left rail. */
export function AddElementMenu({
  onAdded,
  className = '',
}: {
  onAdded?: () => void
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const addBlock = useEditorStore((s) => s.addBlock)
  const setTextRole = useEditorStore((s) => s.setTextRole)
  const addSignatureBlock = useEditorStore((s) => s.addSignatureBlock)
  const addDateBlock = useEditorStore((s) => s.addDateBlock)

  function run(fn: () => void) {
    fn()
    setOpen(false)
    onAdded?.()
  }

  return (
    <div className={`relative ${className}`}>
      <Button
        type="button"
        size="sm"
        variant="secondary"
        className="w-full justify-start gap-1"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <Plus className="h-3.5 w-3.5" />
        Add
      </Button>
      {open && (
        <div className="absolute left-0 top-full z-50 mt-1 w-48 rounded-lg border ui-border ui-panel-card py-1 shadow-lg">
          <MenuItem
            label="Text"
            onClick={() =>
              run(() => {
                addBlock()
                setTextRole('paragraph')
              })
            }
          />
          <MenuItem
            label="Quote"
            onClick={() =>
              run(() => {
                addBlock()
                setTextRole('quote')
              })
            }
          />
          <MenuItem
            label="Poem"
            onClick={() =>
              run(() => {
                addBlock()
                setTextRole('poem')
              })
            }
          />
          <div className="my-1 border-t ui-border" />
          <MenuItem
            label="Text signature"
            onClick={() => run(() => addSignatureBlock('Signature', 'simple', { mode: 'text' }))}
          />
          <MenuItem
            label="Image signature"
            onClick={() => run(() => addSignatureBlock('', 'simple', { mode: 'image' }))}
          />
          <MenuItem label="Date" onClick={() => run(() => addDateBlock())} />
        </div>
      )}
    </div>
  )
}

function MenuItem({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      className="block w-full px-3 py-1.5 text-left text-sm hover:bg-[var(--panel-muted)]"
      onClick={onClick}
    >
      {label}
    </button>
  )
}

/** Compose left rail: Add + Pages + Layers (single structural home). */
export function ComposeLeftRail() {
  return (
    <div className="space-y-3">
      <AddElementMenu />
      <div className="border-t ui-border pt-2">
        <CollapsiblePanel
          title="Pages"
          storageKey="azura:compose:pages"
          defaultOpen={true}
          aside={<FileStack className="h-3 w-3 ui-muted" />}
        >
          <PageThumbnails orientation="vertical" />
        </CollapsiblePanel>
      </div>
      <div className="border-t ui-border pt-2">
        <CollapsiblePanel
          title="Layers"
          storageKey="azura:compose:layers"
          defaultOpen={true}
          aside={<Layers className="h-3 w-3 ui-muted" />}
        >
          <LayersPanel />
        </CollapsiblePanel>
      </div>
      <p className="text-[10px] leading-relaxed text-stone-400">
        Page = sheet · Layer = stack order · Element = selected block on the canvas.
      </p>
    </div>
  )
}
