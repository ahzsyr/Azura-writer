'use client'

import { useEditorStore } from '@/hooks/useEditorStore'
import { Button } from '@/components/ui/button'

const ROWS: Array<{ keys: string; action: string }> = [
  { keys: '⌘/Ctrl+Z', action: 'Undo' },
  { keys: '⌘/Ctrl+Shift+Z · Y', action: 'Redo' },
  { keys: '⌘/Ctrl+C / V', action: 'Copy / paste elements' },
  { keys: '⌘/Ctrl+Shift+C / V', action: 'Copy / paste style' },
  { keys: '⌘/Ctrl+D', action: 'Duplicate' },
  { keys: '⌘/Ctrl+G', action: 'Group' },
  { keys: '⌘/Ctrl+Shift+G', action: 'Ungroup' },
  { keys: '⌘/Ctrl+A', action: 'Select all' },
  { keys: '⌘/Ctrl+S', action: 'Save' },
  { keys: '⌘/Ctrl+O', action: 'Open' },
  { keys: '⌘/Ctrl+PageUp / PageDown', action: 'Previous / next page' },
  { keys: '⌘/Ctrl + / −', action: 'Zoom in / out' },
  { keys: '⌘/Ctrl+]', action: 'Bring forward' },
  { keys: '⌘/Ctrl+[', action: 'Send backward' },
  { keys: '⌘/Ctrl+Shift+]', action: 'Bring to front' },
  { keys: '⌘/Ctrl+Shift+[', action: 'Send to back' },
  { keys: 'Delete / Backspace', action: 'Delete selected' },
  { keys: 'F', action: 'Toggle Present layout' },
  { keys: 'T', action: 'Add text' },
  { keys: 'S', action: 'Add text signature' },
  { keys: 'D', action: 'Add date' },
  { keys: 'V', action: 'Select tool' },
  { keys: 'Space', action: 'Play / stop writing preview' },
  { keys: 'Escape', action: 'Exit edit / Present / deselect' },
  { keys: 'Double-click', action: 'Edit content' },
  { keys: 'Shift / Ctrl+Click', action: 'Multi-select' },
  { keys: 'Arrows', action: 'Nudge 1 pt' },
  { keys: 'Shift+Arrow', action: 'Nudge 10 pt' },
  { keys: 'Alt+Left / Right', action: 'Fine nudge 0.5 pt' },
  { keys: 'Alt+Up / Down', action: 'Previous / next page' },
  { keys: 'Alt+drag', action: 'Disable snap temporarily' },
  { keys: 'Text edit mode', action: 'Studio shortcuts pause; Esc exits' },
  { keys: '?', action: 'This help' },
]

export function ShortcutsHelp() {
  const open = useEditorStore((s) => s.showShortcutsHelp)
  const setOpen = useEditorStore((s) => s.setShowShortcutsHelp)
  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard shortcuts"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-md rounded-lg border ui-border ui-chrome p-4 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Keyboard shortcuts</h2>
          <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
            Close
          </Button>
        </div>
        <ul className="max-h-[60vh] space-y-1.5 overflow-y-auto text-sm">
          {ROWS.map((row) => (
            <li key={row.keys} className="flex items-baseline justify-between gap-3">
              <span className="font-mono text-[11px] ui-muted">{row.keys}</span>
              <span className="text-right text-xs">{row.action}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
