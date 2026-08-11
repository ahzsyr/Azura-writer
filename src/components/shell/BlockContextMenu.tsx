'use client'

import { useEffect, useRef } from 'react'
import { useEditorStore } from '@/hooks/useEditorStore'

type Props = {
  x: number
  y: number
  onClose: () => void
}

export function BlockContextMenu({ x, y, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const duplicateSelected = useEditorStore((s) => s.duplicateSelected)
  const deleteSelected = useEditorStore((s) => s.deleteSelected)
  const copyStyle = useEditorStore((s) => s.copyStyle)
  const pasteStyle = useEditorStore((s) => s.pasteStyle)
  const bringForward = useEditorStore((s) => s.bringForward)
  const bringToFront = useEditorStore((s) => s.bringToFront)
  const sendBackward = useEditorStore((s) => s.sendBackward)
  const sendToBack = useEditorStore((s) => s.sendToBack)
  const setBlockLocked = useEditorStore((s) => s.setBlockLocked)
  const setBlockVisible = useEditorStore((s) => s.setBlockVisible)
  const doc = useEditorStore((s) => s.document)
  const selectedBlockIds = useEditorStore((s) => s.selectedBlockIds)

  const primaryId = selectedBlockIds[0] ?? doc.activeBlockId
  const primary = doc.blocks.find((b) => b.id === primaryId)
  const locked = Boolean(primary?.locked)
  const hidden = primary?.visible === false

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  function run(fn: () => void) {
    fn()
    onClose()
  }

  const items: Array<{ label: string; action: () => void; danger?: boolean }> = [
    { label: 'Duplicate', action: () => run(duplicateSelected) },
    { label: 'Delete', action: () => run(deleteSelected), danger: true },
    { label: 'Copy style', action: () => run(copyStyle) },
    { label: 'Paste style', action: () => run(pasteStyle) },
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
  ]

  const left = Math.min(x, typeof window !== 'undefined' ? window.innerWidth - 180 : x)
  const top = Math.min(y, typeof window !== 'undefined' ? window.innerHeight - 320 : y)

  return (
    <div
      ref={ref}
      className="fixed z-[90] min-w-[160px] rounded-md border ui-border ui-chrome py-1 shadow-lg"
      style={{ left, top }}
      role="menu"
    >
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          role="menuitem"
          className={`block w-full px-3 py-1.5 text-left text-xs hover:bg-[var(--panel-muted)] ${
            item.danger ? 'text-red-700' : ''
          }`}
          onClick={item.action}
        >
          {item.label}
        </button>
      ))}
    </div>
  )
}
