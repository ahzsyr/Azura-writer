'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useEditorStore } from '@/hooks/useEditorStore'
import { isBlockModifiedFromOrigin } from '@/lib/document/template'

type Props = {
  x: number
  y: number
  onClose: () => void
}

export function BlockContextMenu({ x, y, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ left: x, top: y })
  const duplicateSelected = useEditorStore((s) => s.duplicateSelected)
  const deleteSelected = useEditorStore((s) => s.deleteSelected)
  const copySelected = useEditorStore((s) => s.copySelected)
  const pasteBlocks = useEditorStore((s) => s.pasteBlocks)
  const copyStyle = useEditorStore((s) => s.copyStyle)
  const pasteStyle = useEditorStore((s) => s.pasteStyle)
  const groupSelected = useEditorStore((s) => s.groupSelected)
  const ungroupSelected = useEditorStore((s) => s.ungroupSelected)
  const bringForward = useEditorStore((s) => s.bringForward)
  const bringToFront = useEditorStore((s) => s.bringToFront)
  const sendBackward = useEditorStore((s) => s.sendBackward)
  const sendToBack = useEditorStore((s) => s.sendToBack)
  const setBlockLocked = useEditorStore((s) => s.setBlockLocked)
  const setBlockVisible = useEditorStore((s) => s.setBlockVisible)
  const resetSelectedBlocksToTemplateOrigin = useEditorStore(
    (s) => s.resetSelectedBlocksToTemplateOrigin,
  )
  const enterContentEdit = useEditorStore((s) => s.enterContentEdit)
  const doc = useEditorStore((s) => s.document)
  const selectedBlockIds = useEditorStore((s) => s.selectedBlockIds)

  const primaryId = selectedBlockIds[0] ?? doc.activeBlockId
  const primary = doc.blocks.find((b) => b.id === primaryId)
  const selectedBlocks = doc.blocks.filter((b) => selectedBlockIds.includes(b.id))
  const actionBlocks = selectedBlocks.length ? selectedBlocks : primary ? [primary] : []
  const locked = actionBlocks.length > 0 && actionBlocks.every((b) => b.locked)
  const hidden = actionBlocks.length > 0 && actionBlocks.every((b) => b.visible === false)
  const hasTemplateBlocks = actionBlocks.some((b) => b.templateOrigin)
  const hasModifiedTemplateBlocks = actionBlocks.some(isBlockModifiedFromOrigin)
  const canGroup = selectedBlockIds.length >= 2
  const canUngroup = selectedBlockIds.some((id) =>
    Boolean(doc.blocks.find((b) => b.id === id)?.groupId),
  )

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const pad = 8
    const rect = el.getBoundingClientRect()
    const left = Math.min(Math.max(pad, x), window.innerWidth - rect.width - pad)
    const top = Math.min(Math.max(pad, y), window.innerHeight - rect.height - pad)
    setPos({ left, top })
  }, [x, y])

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    // Listen after the opening contextmenu gesture settles.
    const id = window.setTimeout(() => {
      window.addEventListener('pointerdown', onDown, true)
    }, 0)
    window.addEventListener('keydown', onKey)
    return () => {
      window.clearTimeout(id)
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  function run(fn: () => void) {
    fn()
    onClose()
  }

  const items: Array<{ label: string; action: () => void; danger?: boolean }> = [
    {
      label: 'Edit content',
      action: () => {
        if (primaryId) run(() => enterContentEdit(primaryId))
        else onClose()
      },
    },
    { label: 'Duplicate', action: () => run(duplicateSelected) },
    { label: 'Copy', action: () => run(copySelected) },
    { label: 'Paste', action: () => run(pasteBlocks) },
    { label: 'Delete', action: () => run(deleteSelected), danger: true },
    { label: 'Copy style', action: () => run(copyStyle) },
    { label: 'Paste style', action: () => run(pasteStyle) },
  ]
  if (canGroup) {
    items.push({ label: 'Group', action: () => run(groupSelected) })
  }
  if (canUngroup) {
    items.push({ label: 'Ungroup', action: () => run(ungroupSelected) })
  }
  items.push(
    { label: 'Bring forward', action: () => run(bringForward) },
    { label: 'Bring to front', action: () => run(bringToFront) },
    { label: 'Send backward', action: () => run(sendBackward) },
    { label: 'Send to back', action: () => run(sendToBack) },
    {
      label: locked ? 'Unlock' : 'Lock',
      action: () => {
        if (primaryId) run(() => setBlockLocked(primaryId, !locked))
        else onClose()
      },
    },
    {
      label: hidden ? 'Show' : 'Hide',
      action: () => {
        if (primaryId) run(() => setBlockVisible(primaryId, hidden))
        else onClose()
      },
    },
  )
  if (hasTemplateBlocks) {
    items.push(
      {
        label: hasModifiedTemplateBlocks ? 'Template: modified' : 'Template: original',
        action: onClose,
      },
      {
        label: 'Reset template position',
        action: () => run(() => resetSelectedBlocksToTemplateOrigin('position')),
      },
      {
        label: 'Reset template style',
        action: () => run(() => resetSelectedBlocksToTemplateOrigin('style')),
      },
      {
        label: 'Reset template all',
        action: () => run(() => resetSelectedBlocksToTemplateOrigin('all')),
      },
    )
  }

  const menu = (
    <div
      ref={ref}
      className="pointer-events-auto fixed z-[200] min-w-[160px] rounded-md border ui-border ui-chrome py-1 shadow-lg"
      style={{ left: pos.left, top: pos.top }}
      role="menu"
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          role="menuitem"
          className={`block w-full px-3 py-1.5 text-left text-xs hover:bg-[var(--panel-muted)] ${
            item.danger ? 'text-red-700' : ''
          }`}
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            item.action()
          }}
        >
          {item.label}
        </button>
      ))}
    </div>
  )

  if (typeof document === 'undefined') return null
  return createPortal(menu, document.body)
}
