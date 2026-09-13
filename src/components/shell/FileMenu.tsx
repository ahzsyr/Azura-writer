'use client'

import { useEffect, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { useEditorStore } from '@/hooks/useEditorStore'
import { parseWriterFile } from '@/lib/document'
import {
  autosaveDocumentAsync,
  listRecentProjects,
  openWrdocFromDisk,
  projectRepository,
  runDiskSave,
} from '@/lib/persistence'

/** Hidden .wrdoc picker — always mount once so Open / ⌘O fallback work in every mode. */
export function WrdocOpenInput() {
  const replaceDocument = useEditorStore((s) => s.replaceDocument)
  const setFileSession = useEditorStore((s) => s.setFileSession)

  return (
    <input
      type="file"
      data-azura-file-open
      accept=".wrdoc,application/json"
      className="hidden"
      onChange={async (e) => {
        const file = e.target.files?.[0]
        if (!file) return
        try {
          const text = await file.text()
          const parsed = parseWriterFile(text)
          const opened = { ...parsed.document, docName: file.name }
          replaceDocument(opened)
          setFileSession({ handle: null, suggestedName: file.name })
          void autosaveDocumentAsync(opened)
        } catch (err) {
          console.error(err)
          window.alert('Could not open document. Check that it is a valid .wrdoc file.')
        }
        e.target.value = ''
      }}
    />
  )
}

export async function openDocumentFromDisk(): Promise<void> {
  const s = useEditorStore.getState()
  const result = await openWrdocFromDisk()
  if (result.ok) {
    try {
      const parsed = parseWriterFile(result.text)
      const opened = { ...parsed.document, docName: result.session.suggestedName }
      s.replaceDocument(opened)
      s.setFileSession(result.session)
      void autosaveDocumentAsync(opened)
    } catch (err) {
      console.error(err)
      window.alert('Could not open document. Check that it is a valid .wrdoc file.')
    }
    return
  }
  if (!result.cancelled) {
    document.querySelector<HTMLInputElement>('[data-azura-file-open]')?.click()
  }
}

function saveDocument(mode: 'save' | 'saveAs') {
  const s = useEditorStore.getState()
  void runDiskSave(mode, {
    doc: s.document,
    fileSession: s.fileSession,
    setSaveStatus: s.setSaveStatus,
    setFileSession: s.setFileSession,
    setDocName: s.setDocName,
    getLatestDoc: () => useEditorStore.getState().document,
  })
}

/** File dropdown — New / Open / Save / Save As / Recent (Compose · Setup · Calligraphy). */
export function FileMenu() {
  const [open, setOpen] = useState(false)
  const [recent, setRecent] = useState<Array<{ id: string; title: string; modifiedAt: string }>>([])
  const setShowTemplatePicker = useEditorStore((s) => s.setShowTemplatePicker)
  const replaceDocument = useEditorStore((s) => s.replaceDocument)
  const setFileSession = useEditorStore((s) => s.setFileSession)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    function onDocClick(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDocClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDocClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  function close() {
    setOpen(false)
  }

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        className={`flex items-center gap-0.5 rounded px-2 py-1 text-xs transition-colors ${
          open ? 'bg-[var(--panel-muted)]' : 'hover:bg-[var(--panel-muted)]'
        }`}
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        File
        <ChevronDown className="h-2.5 w-2.5 ui-muted" />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute left-0 top-full z-50 mt-0.5 min-w-[180px] rounded-lg border ui-border ui-panel-card py-1 shadow-xl"
        >
          <MenuRow
            label="New…"
            shortcut="⌘N"
            onClick={() => {
              setShowTemplatePicker(true)
              close()
            }}
          />
          <MenuRow
            label="Open…"
            shortcut="⌘O"
            onClick={() => {
              close()
              void openDocumentFromDisk()
            }}
          />
          <div className="my-1 border-t ui-border" />
          <MenuRow
            label="Save"
            shortcut="⌘S"
            onClick={() => {
              close()
              saveDocument('save')
            }}
          />
          <MenuRow
            label="Save As…"
            shortcut="⌘⇧S"
            onClick={() => {
              close()
              saveDocument('saveAs')
            }}
          />
          <div className="my-1 border-t ui-border" />
          {recent.length === 0 ? (
            <button
              type="button"
              className="w-full px-3 py-1.5 text-left text-sm ui-muted hover:bg-[var(--panel-muted)]"
              onClick={() => setRecent(listRecentProjects())}
            >
              Open Recent
            </button>
          ) : (
            recent.map((r) => (
              <button
                key={r.id}
                type="button"
                className="block w-full truncate px-3 py-1.5 text-left text-sm hover:bg-[var(--panel-muted)]"
                onClick={() => {
                  close()
                  void projectRepository.load(r.id).then((result) => {
                    if (!result.ok) return
                    replaceDocument(result.document)
                    setFileSession({
                      handle: null,
                      suggestedName: `${result.document.docName.replace(/\.wrdoc$/i, '')}.wrdoc`,
                    })
                    void autosaveDocumentAsync(result.document)
                  })
                }}
              >
                {r.title}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  )
}

function MenuRow({
  label,
  shortcut,
  onClick,
}: {
  label: string
  shortcut?: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      role="menuitem"
      className="flex w-full items-center justify-between gap-6 px-3 py-1.5 text-left text-sm hover:bg-[var(--panel-muted)]"
      onClick={onClick}
    >
      <span>{label}</span>
      {shortcut ? <span className="shrink-0 text-[10px] ui-muted">{shortcut}</span> : null}
    </button>
  )
}
