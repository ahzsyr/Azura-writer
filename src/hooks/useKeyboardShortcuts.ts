'use client'

import { useEffect } from 'react'
import { useEditorStore } from '@/hooks/useEditorStore'
import {
  serializeWriterFile,
  toWriterFile,
} from '@/lib/document'
import { autosaveDocument } from '@/lib/persistence'
import { downloadBlob } from '@/lib/export'

function isTypingTarget(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement)) return false
  const tag = t.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t.isContentEditable
}

/** Pure handler used by the hook and unit tests. */
export function handleEditorShortcut(
  e: KeyboardEvent,
  opts: {
    isTyping: boolean
    getState: () => ReturnType<typeof useEditorStore.getState>
  },
): boolean {
  const s = opts.getState()
  const mod = e.metaKey || e.ctrlKey
  const key = e.key
  const lower = key.toLowerCase()

  // Escape always exits content edit / fullscreen / clears selection, even while typing in the overlay.
  if (key === 'Escape') {
    e.preventDefault()
    if (s.showShortcutsHelp) {
      s.setShowShortcutsHelp(false)
      return true
    }
    if (s.editingBlockId) {
      s.exitContentEdit()
      return true
    }
    if (s.canvasFullscreen) {
      s.setCanvasFullscreen(false)
      return true
    }
    if (!opts.isTyping) {
      s.clearSelection()
      return true
    }
    return false
  }

  if (opts.isTyping) return false

  if (lower === 'f' && !mod && !e.altKey) {
    e.preventDefault()
    s.setCanvasFullscreen(!s.canvasFullscreen)
    return true
  }

  if (mod && lower === 'z' && !e.shiftKey) {
    e.preventDefault()
    s.undo()
    return true
  }
  if ((mod && lower === 'z' && e.shiftKey) || (mod && lower === 'y')) {
    e.preventDefault()
    s.redo()
    return true
  }
  if (mod && lower === 'c') {
    if (!s.canvasFocused) return false
    e.preventDefault()
    if (e.shiftKey) s.copyStyle()
    else s.copySelected()
    return true
  }
  if (mod && lower === 'v') {
    if (!s.canvasFocused) return false
    e.preventDefault()
    if (e.shiftKey) s.pasteStyle()
    else s.pasteBlocks()
    return true
  }
  if (mod && lower === 'd') {
    e.preventDefault()
    s.duplicateSelected()
    return true
  }
  if (mod && lower === 'g') {
    e.preventDefault()
    if (e.shiftKey) s.ungroupSelected()
    else s.groupSelected()
    return true
  }
  if (mod && lower === 'a') {
    e.preventDefault()
    s.selectAllBlocks()
    return true
  }
  if (mod && lower === 's') {
    e.preventDefault()
    const doc = s.document
    const file = toWriterFile(doc)
    const blob = new Blob([serializeWriterFile(file)], { type: 'application/json' })
    downloadBlob(blob, doc.docName.endsWith('.wrdoc') ? doc.docName : `${doc.docName}.wrdoc`)
    const result = autosaveDocument(doc)
    if (result.ok) s.setSaveStatus('saved', Date.now())
    else s.setSaveStatus('unsaved')
    return true
  }
  if (mod && lower === 'o') {
    e.preventDefault()
    const input = document.querySelector<HTMLInputElement>('[data-azura-file-open]')
    input?.click()
    return true
  }
  if (mod && (key === '=' || key === '+' || lower === '=')) {
    e.preventDefault()
    s.setZoom(Math.min(2.5, s.zoom + 0.1))
    return true
  }
  if (mod && (key === '-' || key === '_')) {
    e.preventDefault()
    s.setZoom(Math.max(0.25, s.zoom - 0.1))
    return true
  }
  if (mod && key === ']') {
    e.preventDefault()
    if (e.shiftKey) {
      s.bringToFront()
    } else {
      s.bringForward()
    }
    return true
  }
  if (mod && key === '[') {
    e.preventDefault()
    if (e.shiftKey) {
      s.sendToBack()
    } else {
      s.sendBackward()
    }
    return true
  }
  if (key === 'Delete' || key === 'Backspace') {
    e.preventDefault()
    s.deleteSelected()
    return true
  }
  if (key === '?' || (e.shiftKey && key === '/')) {
    e.preventDefault()
    s.setShowShortcutsHelp(!s.showShortcutsHelp)
    return true
  }
  const step = e.altKey ? 0.5 : e.shiftKey ? 10 : 1
  if (key === 'ArrowLeft') {
    e.preventDefault()
    s.nudgeSelected(-step, 0)
    return true
  }
  if (key === 'ArrowRight') {
    e.preventDefault()
    s.nudgeSelected(step, 0)
    return true
  }
  if (key === 'ArrowUp') {
    e.preventDefault()
    s.nudgeSelected(0, -step)
    return true
  }
  if (key === 'ArrowDown') {
    e.preventDefault()
    s.nudgeSelected(0, step)
    return true
  }
  return false
}

export function useKeyboardShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      handleEditorShortcut(e, {
        isTyping: isTypingTarget(e.target),
        getState: () => useEditorStore.getState(),
      })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
