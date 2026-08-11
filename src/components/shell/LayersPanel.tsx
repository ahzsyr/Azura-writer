'use client'

import { useMemo, useState } from 'react'
import { useEditorStore } from '@/hooks/useEditorStore'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import {
  blocksOnPageByZ,
  resolveBlockText,
  type WriterBlock,
} from '@/lib/document'
import { BlockContextMenu } from '@/components/shell/BlockContextMenu'

function blockLabel(b: WriterBlock): string {
  if (b.type === 'signature') {
    if (b.imageUrl) return 'Signature · photo'
    return `Signature · ${b.text.slice(0, 24) || '…'}`
  }
  if (b.type === 'date') return `Date · ${resolveBlockText(b).slice(0, 20)}`
  if (b.type === 'writer') return resolveBlockText(b).slice(0, 32)
  return b.text.slice(0, 32) || 'Empty text'
}

function typeBadge(type: WriterBlock['type']): string {
  if (type === 'signature') return 'Sig'
  if (type === 'date') return 'Date'
  if (type === 'writer') return 'By'
  return 'Text'
}

export function LayersPanel() {
  const doc = useEditorStore((s) => s.document)
  const selectedBlockIds = useEditorStore((s) => s.selectedBlockIds)
  const selectBlock = useEditorStore((s) => s.selectBlock)
  const setActiveBlock = useEditorStore((s) => s.setActiveBlock)
  const setBlockLocked = useEditorStore((s) => s.setBlockLocked)
  const setBlockVisible = useEditorStore((s) => s.setBlockVisible)
  const reorderBlocksOnPage = useEditorStore((s) => s.reorderBlocksOnPage)
  const bringForward = useEditorStore((s) => s.bringForward)
  const bringToFront = useEditorStore((s) => s.bringToFront)
  const sendBackward = useEditorStore((s) => s.sendBackward)
  const sendToBack = useEditorStore((s) => s.sendToBack)
  const [dragId, setDragId] = useState<string | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number; blockId: string } | null>(
    null,
  )

  // Top of list = front (highest z)
  const layers = useMemo(
    () => [...blocksOnPageByZ(doc)].reverse(),
    [doc],
  )
  const orderedFrontToBack = layers.map((b) => b.id)

  function onDrop(targetId: string) {
    if (!dragId || dragId === targetId) {
      setDragId(null)
      return
    }
    const next = [...orderedFrontToBack]
    const from = next.indexOf(dragId)
    const to = next.indexOf(targetId)
    if (from < 0 || to < 0) {
      setDragId(null)
      return
    }
    next.splice(from, 1)
    next.splice(to, 0, dragId)
    reorderBlocksOnPage(next)
    setDragId(null)
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <Label className="text-[11px] uppercase tracking-[0.12em] text-stone-500">
          Layers
        </Label>
        <span className="text-[10px] ui-muted">Top = front</span>
      </div>

      <div className="max-h-64 space-y-0.5 overflow-y-auto rounded-md border border-stone-200 bg-white p-1">
        {layers.length === 0 && (
          <p className="px-2 py-3 text-xs text-stone-400">No layers on this page</p>
        )}
        {layers.map((b) => {
          const active = doc.activeBlockId === b.id
          const checked = selectedBlockIds.includes(b.id)
          return (
            <div
              key={b.id}
              draggable
              onDragStart={() => setDragId(b.id)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => onDrop(b.id)}
              onContextMenu={(e) => {
                e.preventDefault()
                selectBlock(b.id)
                setMenu({ x: e.clientX, y: e.clientY, blockId: b.id })
              }}
              className={`flex cursor-grab items-center gap-1.5 rounded-md px-1.5 py-1.5 text-sm active:cursor-grabbing ${
                active
                  ? 'bg-stone-800 text-white'
                  : checked
                    ? 'bg-stone-100'
                    : 'hover:bg-stone-50'
              } ${dragId === b.id ? 'opacity-60' : ''}`}
            >
              <button
                type="button"
                className="min-w-0 flex-1 text-left"
                onClick={(e) =>
                  selectBlock(b.id, {
                    additive: e.shiftKey,
                    toggle: e.metaKey || e.ctrlKey,
                  })
                }
                onDoubleClick={() => setActiveBlock(b.id)}
              >
                <span
                  className={`mr-1.5 inline-block rounded px-1 text-[9px] uppercase tracking-wide ${
                    active ? 'bg-white/20' : 'bg-stone-200 text-stone-600'
                  }`}
                >
                  {typeBadge(b.type)}
                </span>
                <span className="truncate">
                  {b.locked ? '[L] ' : ''}
                  {b.visible === false ? '[H] ' : ''}
                  {blockLabel(b)}
                </span>
              </button>
              <button
                type="button"
                className={`shrink-0 px-1 text-[10px] ${active ? 'opacity-70' : 'text-stone-400'}`}
                onClick={() => setBlockLocked(b.id, !b.locked)}
              >
                {b.locked ? 'Unlock' : 'Lock'}
              </button>
              <button
                type="button"
                className={`shrink-0 px-1 text-[10px] ${active ? 'opacity-70' : 'text-stone-400'}`}
                onClick={() => setBlockVisible(b.id, b.visible === false)}
              >
                {b.visible === false ? 'Show' : 'Hide'}
              </button>
            </div>
          )
        })}
      </div>

      <div className="grid grid-cols-2 gap-1">
        <Button type="button" size="sm" variant="outline" className="h-7 text-[11px]" onClick={bringForward}>
          Forward
        </Button>
        <Button type="button" size="sm" variant="outline" className="h-7 text-[11px]" onClick={bringToFront}>
          To front
        </Button>
        <Button type="button" size="sm" variant="outline" className="h-7 text-[11px]" onClick={sendBackward}>
          Backward
        </Button>
        <Button type="button" size="sm" variant="outline" className="h-7 text-[11px]" onClick={sendToBack}>
          To back
        </Button>
      </div>

      {menu && (
        <BlockContextMenu
          x={menu.x}
          y={menu.y}
          onClose={() => setMenu(null)}
        />
      )}
    </div>
  )
}
