'use client'

import { useState } from 'react'
import { useEditorStore } from '@/hooks/useEditorStore'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { resolveBlockText, type WriterBlock } from '@/lib/document'

function blockLabel(b: WriterBlock): string {
  if (b.type === 'signature') {
    if (b.imageUrl) return 'Signature · photo'
    return `Signature · ${b.text.slice(0, 24) || '…'}`
  }
  if (b.type === 'date') return `Written Date · ${resolveBlockText(b).slice(0, 20)}`
  if (b.type === 'writer') return resolveBlockText(b).slice(0, 32)
  return b.text.slice(0, 32) || 'Empty text box'
}

function typeBadge(type: WriterBlock['type']): string {
  if (type === 'signature') return 'Sig'
  if (type === 'date') return 'Date'
  if (type === 'writer') return 'By'
  return 'Text'
}

export function TextBoxList() {
  const doc = useEditorStore((s) => s.document)
  const selectedBlockIds = useEditorStore((s) => s.selectedBlockIds)
  const selectBlock = useEditorStore((s) => s.selectBlock)
  const selectAllBlocks = useEditorStore((s) => s.selectAllBlocks)
  const setActiveBlock = useEditorStore((s) => s.setActiveBlock)
  const clearSelection = useEditorStore((s) => s.clearSelection)
  const duplicateSelected = useEditorStore((s) => s.duplicateSelected)
  const deleteSelected = useEditorStore((s) => s.deleteSelected)
  const applyStyleToSelection = useEditorStore((s) => s.applyStyleToSelection)
  const applyMotionToSelection = useEditorStore((s) => s.applyMotionToSelection)
  const applyEffectsToSelection = useEditorStore((s) => s.applyEffectsToSelection)
  const applyEverythingToSelection = useEditorStore((s) => s.applyEverythingToSelection)
  const copyStyle = useEditorStore((s) => s.copyStyle)
  const pasteStyle = useEditorStore((s) => s.pasteStyle)
  const setSyncSelectedStyle = useEditorStore((s) => s.setSyncSelectedStyle)
  const syncSelectedStyle = useEditorStore((s) => s.syncSelectedStyle)
  const removeBlock = useEditorStore((s) => s.removeBlock)
  const setBlockLocked = useEditorStore((s) => s.setBlockLocked)
  const setBlockVisible = useEditorStore((s) => s.setBlockVisible)
  const reorderTextBoxes = useEditorStore((s) => s.reorderTextBoxes)
  const [dragId, setDragId] = useState<string | null>(null)

  const pageBlocks = doc.blocks.filter((b) => b.pageId === doc.activePageId)
  const orderedIds = pageBlocks.map((b) => b.id)
  const selectedOnPage = selectedBlockIds.filter((id) =>
    pageBlocks.some((b) => b.id === id),
  )
  const allSelected =
    pageBlocks.length > 0 && pageBlocks.every((b) => selectedBlockIds.includes(b.id))
  const multi = selectedOnPage.length > 1
  const canReorder = pageBlocks.length > 1

  function toggleAll() {
    if (allSelected) clearSelection()
    else selectAllBlocks()
  }

  function toggleOne(id: string) {
    selectBlock(id, { toggle: true })
  }

  function moveBlock(id: string, direction: -1 | 1) {
    const from = orderedIds.indexOf(id)
    const to = from + direction
    if (from < 0 || to < 0 || to >= orderedIds.length) return
    const next = [...orderedIds]
    next.splice(from, 1)
    next.splice(to, 0, id)
    reorderTextBoxes(next)
  }

  function onDrop(targetId: string) {
    if (!dragId || dragId === targetId) {
      setDragId(null)
      return
    }
    const next = [...orderedIds]
    const from = next.indexOf(dragId)
    const to = next.indexOf(targetId)
    if (from < 0 || to < 0) {
      setDragId(null)
      return
    }
    next.splice(from, 1)
    next.splice(to, 0, dragId)
    reorderTextBoxes(next)
    setDragId(null)
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <Label className="text-[11px] uppercase tracking-[0.12em] text-stone-500">
          Text boxes
        </Label>
        <div className="flex items-center gap-2">
          {canReorder && (
            <span className="text-[10px] ui-muted">Drag or ↑↓ · top writes first</span>
          )}
          <button
            type="button"
            className="rounded px-1.5 py-0.5 text-[10px] text-stone-600 hover:bg-stone-200"
            onClick={toggleAll}
          >
            {allSelected ? 'Clear' : 'Select all'}
          </button>
        </div>
      </div>

      <div className="max-h-52 space-y-1 overflow-y-auto rounded-md border border-stone-200 bg-white p-1">
        {pageBlocks.length === 0 && (
          <p className="px-2 py-3 text-xs text-stone-400">No text boxes on this page</p>
        )}
        {pageBlocks.map((b, index) => {
          const checked = selectedBlockIds.includes(b.id)
          const active = doc.activeBlockId === b.id
          return (
            <div
              key={b.id}
              draggable={canReorder}
              onDragStart={() => {
                if (!canReorder) return
                setDragId(b.id)
              }}
              onDragOver={(e) => {
                if (!canReorder) return
                e.preventDefault()
              }}
              onDrop={() => onDrop(b.id)}
              onDragEnd={() => setDragId(null)}
              className={`flex items-center gap-1.5 rounded-md px-1.5 py-1.5 text-sm ${
                canReorder ? 'cursor-grab active:cursor-grabbing' : ''
              } ${
                active ? 'bg-stone-800 text-white' : checked ? 'bg-stone-100' : 'hover:bg-stone-50'
              } ${dragId === b.id ? 'opacity-60' : ''}`}
            >
              {canReorder && (
                <div className="flex shrink-0 flex-col gap-0.5">
                  <button
                    type="button"
                    className={`h-4 w-5 rounded text-[10px] leading-none ${
                      active
                        ? 'text-white/70 hover:bg-white/15'
                        : 'text-stone-400 hover:bg-stone-200 hover:text-stone-700'
                    } disabled:opacity-30`}
                    disabled={index === 0}
                    title="Move up"
                    aria-label="Move up"
                    onClick={(e) => {
                      e.stopPropagation()
                      moveBlock(b.id, -1)
                    }}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className={`h-4 w-5 rounded text-[10px] leading-none ${
                      active
                        ? 'text-white/70 hover:bg-white/15'
                        : 'text-stone-400 hover:bg-stone-200 hover:text-stone-700'
                    } disabled:opacity-30`}
                    disabled={index === pageBlocks.length - 1}
                    title="Move down"
                    aria-label="Move down"
                    onClick={(e) => {
                      e.stopPropagation()
                      moveBlock(b.id, 1)
                    }}
                  >
                    ↓
                  </button>
                </div>
              )}
              <input
                type="checkbox"
                className="h-3.5 w-3.5 shrink-0 accent-stone-800"
                checked={checked}
                onChange={() => toggleOne(b.id)}
                onClick={(e) => e.stopPropagation()}
                aria-label={`Select ${blockLabel(b)}`}
              />
              <button
                type="button"
                className="min-w-0 flex-1 text-left"
                onClick={() => setActiveBlock(b.id)}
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
                title={b.locked ? 'Unlock' : 'Lock'}
                onClick={(e) => {
                  e.stopPropagation()
                  setBlockLocked(b.id, !b.locked)
                }}
              >
                {b.locked ? 'Unlock' : 'Lock'}
              </button>
              <button
                type="button"
                className={`shrink-0 px-1 text-[10px] ${active ? 'opacity-70' : 'text-stone-400'}`}
                title={b.visible === false ? 'Show' : 'Hide'}
                onClick={(e) => {
                  e.stopPropagation()
                  setBlockVisible(b.id, b.visible === false)
                }}
              >
                {b.visible === false ? 'Show' : 'Hide'}
              </button>
              {pageBlocks.length > 1 && (
                <button
                  type="button"
                  className={`shrink-0 px-1 text-xs ${active ? 'opacity-70' : 'text-stone-400'}`}
                  onClick={(e) => {
                    e.stopPropagation()
                    removeBlock(b.id)
                  }}
                  aria-label="Remove"
                >
                  ×
                </button>
              )}
            </div>
          )
        })}
      </div>

      {selectedOnPage.length > 0 && (
        <div className="space-y-2 rounded-md border ui-border ui-panel-muted p-2.5">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-medium">
              {selectedOnPage.length} selected
              {multi ? ' · bulk' : ''}
            </p>
            <label className="flex items-center gap-1.5 text-[10px] ui-muted-fg">
              <input
                type="checkbox"
                className="h-3 w-3 accent-stone-800"
                checked={syncSelectedStyle}
                onChange={(e) => setSyncSelectedStyle(e.target.checked)}
              />
              Sync edits
            </label>
          </div>

          <div className="grid grid-cols-2 gap-1">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-[11px]"
              onClick={() => duplicateSelected()}
            >
              Duplicate
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-[11px]"
              onClick={() => deleteSelected()}
              disabled={pageBlocks.length <= 1}
            >
              Delete
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-[11px]"
              onClick={() => copyStyle()}
            >
              Copy style
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-[11px]"
              onClick={() => pasteStyle()}
            >
              Paste style
            </Button>
          </div>

          {multi && (
            <>
              <p className="pt-1 text-[10px] uppercase tracking-wide text-stone-500">
                Apply to selected
              </p>
              <div className="grid grid-cols-2 gap-1">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="h-7 text-[11px]"
                  onClick={() => applyStyleToSelection('selected')}
                >
                  Style
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="h-7 text-[11px]"
                  onClick={() => applyMotionToSelection('selected', true)}
                >
                  Motion
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="h-7 text-[11px]"
                  onClick={() => applyEffectsToSelection('replace', 'selected')}
                >
                  Effects
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="default"
                  className="h-7 text-[11px]"
                  onClick={() => applyEverythingToSelection('selected')}
                >
                  Everything
                </Button>
              </div>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 w-full text-[11px]"
                onClick={() => applyEverythingToSelection('all')}
              >
                Apply active style to all boxes
              </Button>
            </>
          )}
        </div>
      )}
    </div>
  )
}
