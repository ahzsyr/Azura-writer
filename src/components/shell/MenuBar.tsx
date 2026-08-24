'use client'

import { useRef, useState } from 'react'
import { useEditorStore } from '@/hooks/useEditorStore'
import { Button } from '@/components/ui/button'
import {
  Undo2,
  Redo2,
  Grid3X3,
  Download,
  Play,
  Square,
  ChevronDown,
} from 'lucide-react'
import {
  parseWriterFile,
} from '@/lib/document'
import { autosaveDocumentAsync, listRecentProjects, openWrdocFromDisk, projectRepository, runDiskSave } from '@/lib/persistence'
import { createRenderContext } from '@/lib/worker/RenderBridge'
import type { RenderParams } from '@/lib/worker/RenderBridge'
import { buildDocumentScene } from '@/lib/rendering/RenderingEngine'
import { downloadBlob, exportScene, type ExportFormat } from '@/lib/export'
import { ThemeSelector } from '@/components/shell/ThemeSelector'
import { STYLE_PRESET_LABELS, type StylePresetId } from '@/lib/styles/presets'

const STYLE_CHIPS: Exclude<StylePresetId, 'custom'>[] = [
  'clean',
  'natural',
  'school',
  'fountain',
  'calligraphy',
  'messy',
]

interface MenuDropProps {
  label: string
  children: React.ReactNode
  open: boolean
  onToggle: () => void
  onClose: () => void
}

function MenuDrop({ label, children, open, onToggle, onClose }: MenuDropProps) {
  return (
    <div className="relative">
      <button
        type="button"
        className={`flex items-center gap-0.5 rounded px-2 py-1 text-xs transition-colors ${
          open ? 'bg-[var(--panel-muted)]' : 'hover:bg-[var(--panel-muted)]'
        }`}
        onClick={onToggle}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        {label}
        <ChevronDown className="h-2.5 w-2.5 ui-muted" />
      </button>
      {open && (
        <>
          <button
            type="button"
            className="fixed inset-0 z-40"
            aria-label="Close menu"
            onClick={onClose}
            tabIndex={-1}
          />
          <div className="absolute left-0 top-full z-50 mt-0.5 min-w-[160px] rounded-lg border ui-border ui-panel-card py-1 shadow-xl">
            {children}
          </div>
        </>
      )}
    </div>
  )
}

function MenuItem({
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
      className="flex w-full items-center justify-between gap-6 px-3 py-1.5 text-left text-sm hover:bg-[var(--panel-muted)]"
      onClick={onClick}
    >
      <span>{label}</span>
      {shortcut && <span className="shrink-0 text-[10px] ui-muted">{shortcut}</span>}
    </button>
  )
}

function Separator() {
  return <div className="my-1 border-t ui-border" />
}

type ActiveMenu = 'none' | 'file' | 'edit' | 'view' | 'style' | 'export'

export function MenuBar() {
  const doc = useEditorStore((s) => s.document)
  const undo = useEditorStore((s) => s.undo)
  const redo = useEditorStore((s) => s.redo)
  const zoom = useEditorStore((s) => s.zoom)
  const setZoom = useEditorStore((s) => s.setZoom)
  const showGrid = useEditorStore((s) => s.showGrid)
  const setShowGrid = useEditorStore((s) => s.setShowGrid)
  const showRulers = useEditorStore((s) => s.showRulers)
  const setShowRulers = useEditorStore((s) => s.setShowRulers)
  const setShowTemplatePicker = useEditorStore((s) => s.setShowTemplatePicker)
  const replaceDocument = useEditorStore((s) => s.replaceDocument)
  const setDocName = useEditorStore((s) => s.setDocName)
  const applyStyle = useEditorStore((s) => s.applyStyle)
  const stylePresetId = useEditorStore((s) => s.document.stylePresetId)
  const animation = useEditorStore((s) => s.animation)
  const setAnimation = useEditorStore((s) => s.setAnimation)
  const saveStatus = useEditorStore((s) => s.saveStatus)
  const setSaveStatus = useEditorStore((s) => s.setSaveStatus)
  const fileSession = useEditorStore((s) => s.fileSession)
  const setFileSession = useEditorStore((s) => s.setFileSession)
  const setCanvasFullscreen = useEditorStore((s) => s.setCanvasFullscreen)
  const canvasFullscreen = useEditorStore((s) => s.canvasFullscreen)
  const duplicateSelected = useEditorStore((s) => s.duplicateSelected)
  const copySelected = useEditorStore((s) => s.copySelected)
  const pasteBlocks = useEditorStore((s) => s.pasteBlocks)
  const deleteSelected = useEditorStore((s) => s.deleteSelected)
  const copyStyle = useEditorStore((s) => s.copyStyle)
  const pasteStyle = useEditorStore((s) => s.pasteStyle)
  const groupSelected = useEditorStore((s) => s.groupSelected)
  const ungroupSelected = useEditorStore((s) => s.ungroupSelected)
  const selectAllBlocks = useEditorStore((s) => s.selectAllBlocks)
  const bringForward = useEditorStore((s) => s.bringForward)
  const sendBackward = useEditorStore((s) => s.sendBackward)
  const setBlockLocked = useEditorStore((s) => s.setBlockLocked)
  const selectedBlockIds = useEditorStore((s) => s.selectedBlockIds)
  const setShowShortcutsHelp = useEditorStore((s) => s.setShowShortcutsHelp)

  const openRef = useRef<HTMLInputElement>(null)
  const [activeMenu, setActiveMenu] = useState<ActiveMenu>('none')
  const [format, setFormat] = useState<ExportFormat>('png')
  const [dpi, setDpi] = useState(300)
  const [busy, setBusy] = useState(false)
  const [recent, setRecent] = useState<Array<{ id: string; title: string; modifiedAt: string }>>([])

  function toggle(menu: ActiveMenu) {
    setActiveMenu((v) => (v === menu ? 'none' : menu))
  }
  function close() {
    setActiveMenu('none')
  }

  async function handleOpen() {
    const result = await openWrdocFromDisk()
    if (result.ok) {
      try {
        const parsed = parseWriterFile(result.text)
        const opened = { ...parsed.document, docName: result.session.suggestedName }
        replaceDocument(opened)
        setFileSession(result.session)
        void autosaveDocumentAsync(opened)
      } catch (err) {
        console.error(err)
        window.alert('Could not open document. Check that it is a valid .wrdoc file.')
      }
    } else if (!result.cancelled) {
      // FSA unavailable — fall back to hidden file input.
      openRef.current?.click()
    }
    // cancelled → do nothing
  }

  async function onSave() {
    close()
    void runDiskSave('save', {
      doc,
      fileSession,
      setSaveStatus,
      setFileSession,
      setDocName,
      getLatestDoc: () => useEditorStore.getState().document,
    })
  }

  async function onSaveAs() {
    close()
    void runDiskSave('saveAs', {
      doc,
      fileSession,
      setSaveStatus,
      setFileSession,
      setDocName,
      getLatestDoc: () => useEditorStore.getState().document,
    })
  }

  async function onExport() {
    setBusy(true)
    try {
      const exportParams: RenderParams = { activePageId: doc.activePageId, quality: 'high' }
      const ctx = createRenderContext(doc, exportParams)
      const scene = await buildDocumentScene(ctx)
      const blob = await exportScene(ctx, scene, { format, dpi })
      const ext = format === 'jpg' ? 'jpg' : format
      downloadBlob(blob, `handwriting.${ext}`)
      close()
    } finally {
      setBusy(false)
    }
  }

  function toggleWrite() {
    if (animation.playing) {
      setAnimation({ playing: false, progress: 1 })
    } else {
      setAnimation({ playing: true, progress: 0 })
    }
  }

  const saveLabel =
    saveStatus.status === 'saved'
      ? 'Saved'
      : saveStatus.status === 'saving'
        ? 'Saving…'
        : saveStatus.status === 'idle'
          ? 'Saved'
          : 'Unsaved'

  return (
    <header className="flex shrink-0 items-center gap-0.5 border-b ui-border ui-chrome px-2 py-1">
      {/* Brand */}
      <div className="flex shrink-0 items-center gap-1.5 pr-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`/favicon.svg?v=${process.env.NEXT_PUBLIC_APP_VERSION ?? '0'}`}
          alt=""
          width={18}
          height={18}
          className="h-[18px] w-[18px] rounded-[4px] shadow-sm"
          draggable={false}
        />
        <span className="font-[family-name:var(--font-display)] text-sm leading-none">
          <span className="font-semibold tracking-[0.04em]">AZURA</span>
          <span className="ml-1 font-normal ui-muted-fg text-xs">Writer</span>
        </span>
      </div>

      {/* Separator */}
      <div className="h-4 w-px bg-[var(--border-strong)] mr-1" />

      {/* File menu */}
      <MenuDrop label="File" open={activeMenu === 'file'} onToggle={() => toggle('file')} onClose={close}>
        <MenuItem label="New" shortcut="⌘N" onClick={() => { setShowTemplatePicker(true); close() }} />
        <MenuItem label="Open…" shortcut="⌘O" onClick={() => { void handleOpen(); close() }} />
        <Separator />
        <MenuItem label="Save" shortcut="⌘S" onClick={onSave} />
        <MenuItem label="Save As…" shortcut="⌘⇧S" onClick={onSaveAs} />
        <Separator />
        {recent.length === 0 && (
          <button
            type="button"
            className="w-full px-3 py-1.5 text-left text-sm ui-muted"
            onClick={() => setRecent(listRecentProjects())}
          >
            Open Recent
          </button>
        )}
        {recent.map((r) => (
          <button
            key={r.id}
            type="button"
            className="block w-full px-3 py-1.5 text-left text-sm hover:bg-[var(--panel-muted)]"
            onClick={() => {
              void projectRepository.load(r.id).then((result) => {
                if (!result.ok) return
                const loaded = result.document
                replaceDocument(loaded)
                setFileSession({ handle: null, suggestedName: `${loaded.docName.replace(/\.wrdoc$/i, '')}.wrdoc` })
              })
              close()
            }}
          >
            <div className="truncate">{r.title}</div>
            <div className="text-[10px] ui-muted">{new Date(r.modifiedAt).toLocaleDateString()}</div>
          </button>
        ))}
      </MenuDrop>

      {/* Edit menu */}
      <MenuDrop label="Edit" open={activeMenu === 'edit'} onToggle={() => toggle('edit')} onClose={close}>
        <MenuItem label="Undo" shortcut="⌘Z" onClick={() => { undo(); close() }} />
        <MenuItem label="Redo" shortcut="⌘⇧Z" onClick={() => { redo(); close() }} />
        <Separator />
        <MenuItem label="Cut / Delete" shortcut="Del" onClick={() => { deleteSelected(); close() }} />
        <MenuItem label="Copy" shortcut="⌘C" onClick={() => { copySelected(); close() }} />
        <MenuItem label="Paste" shortcut="⌘V" onClick={() => { pasteBlocks(); close() }} />
        <MenuItem label="Duplicate" shortcut="⌘D" onClick={() => { duplicateSelected(); close() }} />
        <MenuItem label="Select All" shortcut="⌘A" onClick={() => { selectAllBlocks(); close() }} />
        <Separator />
        <MenuItem label="Copy Style" shortcut="⌘⇧C" onClick={() => { copyStyle(); close() }} />
        <MenuItem label="Paste Style" shortcut="⌘⇧V" onClick={() => { pasteStyle(); close() }} />
        <Separator />
        <MenuItem label="Group" shortcut="⌘G" onClick={() => { groupSelected(); close() }} />
        <MenuItem label="Ungroup" shortcut="⌘⇧G" onClick={() => { ungroupSelected(); close() }} />
        <Separator />
        <MenuItem label="Bring Forward" shortcut="⌘]" onClick={() => { bringForward(); close() }} />
        <MenuItem label="Send Backward" shortcut="⌘[" onClick={() => { sendBackward(); close() }} />
        <MenuItem
          label="Lock / Unlock"
          onClick={() => {
            const id = selectedBlockIds[0] ?? doc.activeBlockId
            if (id) {
              const locked = Boolean(doc.blocks.find((b) => b.id === id)?.locked)
              setBlockLocked(id, !locked)
            }
            close()
          }}
        />
        <Separator />
        <MenuItem label="Keyboard Shortcuts" shortcut="?" onClick={() => { setShowShortcutsHelp(true); close() }} />
      </MenuDrop>

      {/* View menu */}
      <MenuDrop label="View" open={activeMenu === 'view'} onToggle={() => toggle('view')} onClose={close}>
        <MenuItem label={showGrid ? 'Hide Grid' : 'Show Grid'} shortcut="⌘'" onClick={() => { setShowGrid(!showGrid); close() }} />
        <MenuItem label={showRulers ? 'Hide Rulers' : 'Show Rulers'} onClick={() => { setShowRulers(!showRulers); close() }} />
        <Separator />
        <MenuItem label={`Zoom: ${Math.round(zoom * 100)}%`} onClick={() => { setZoom(1); close() }} />
        <MenuItem label={canvasFullscreen ? 'Exit Fullscreen' : 'Fullscreen'} shortcut="F" onClick={() => { setCanvasFullscreen(!canvasFullscreen); close() }} />
      </MenuDrop>

      {/* Style presets */}
      <MenuDrop label="Style" open={activeMenu === 'style'} onToggle={() => toggle('style')} onClose={close}>
        {STYLE_CHIPS.map((id) => (
          <button
            key={id}
            type="button"
            className={`flex w-full items-center justify-between gap-6 px-3 py-1.5 text-left text-sm hover:bg-[var(--panel-muted)] ${
              stylePresetId === id ? 'font-medium' : ''
            }`}
            onClick={() => {
              applyStyle(id)
              close()
            }}
          >
            <span>{STYLE_PRESET_LABELS[id]}</span>
            {stylePresetId === id && (
              <span className="shrink-0 text-[10px] ui-muted">Active</span>
            )}
          </button>
        ))}
      </MenuDrop>

      {/* Export menu */}
      <MenuDrop label="Export" open={activeMenu === 'export'} onToggle={() => toggle('export')} onClose={close}>
        <div className="px-3 py-2 space-y-2">
          <div>
            <label className="block text-[10px] ui-muted mb-1">Format</label>
            <select
              className="w-full rounded border ui-border bg-[var(--panel-card)] px-2 py-1 text-xs"
              value={format}
              onChange={(e) => setFormat(e.target.value as ExportFormat)}
            >
              <option value="svg">SVG</option>
              <option value="pdf">PDF</option>
              <option value="png">PNG</option>
              <option value="jpg">JPG</option>
            </select>
          </div>
          {(format === 'png' || format === 'jpg') && (
            <div>
              <label className="block text-[10px] ui-muted mb-1">Resolution</label>
              <select
                className="w-full rounded border ui-border bg-[var(--panel-card)] px-2 py-1 text-xs"
                value={dpi}
                onChange={(e) => setDpi(Number(e.target.value))}
              >
                <option value={150}>150 DPI</option>
                <option value={300}>300 DPI</option>
                <option value={600}>600 DPI</option>
              </select>
            </div>
          )}
          <Button type="button" size="sm" className="w-full" disabled={busy} onClick={onExport}>
            {busy ? 'Exporting…' : 'Export'}
          </Button>
        </div>
      </MenuDrop>

      {/* hidden file input */}
      <input
        ref={openRef}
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
            // No FSA handle from <input> — clear any stale handle so Save picks a new file.
            setFileSession({ handle: null, suggestedName: file.name })
            void autosaveDocumentAsync(opened)
          } catch (err) {
            console.error(err)
            window.alert('Could not open document. Check that it is a valid .wrdoc file.')
          }
          e.target.value = ''
        }}
      />

      {/* Doc title */}
      <div className="mx-1 h-4 w-px bg-[var(--border-strong)]" />
      <input
        value={doc.docName.replace(/\.wrdoc$/i, '')}
        onChange={(e) => setDocName(e.target.value ? `${e.target.value}.wrdoc` : 'Untitled.wrdoc')}
        className="max-w-[140px] truncate rounded border border-transparent bg-transparent px-1.5 py-0.5 text-xs ui-muted-fg hover:border-[var(--border-strong)] focus:border-[var(--border-strong)] focus:outline-none"
        aria-label="Document name"
      />
      <span className="ml-1 text-[10px] ui-muted hidden sm:inline" aria-label="Save state">
        {saveLabel}
      </span>

      {/* Right side: quick actions + theme */}
      <div className="ml-auto flex items-center gap-0.5">
        <div className="h-4 w-px bg-[var(--border-strong)] mx-1" />
        <Button type="button" size="sm" variant="ghost" onClick={undo} aria-label="Undo" title="Undo (⌘Z)">
          <Undo2 className="h-3.5 w-3.5" />
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={redo} aria-label="Redo" title="Redo (⌘⇧Z)">
          <Redo2 className="h-3.5 w-3.5" />
        </Button>
        <div className="h-4 w-px bg-[var(--border-strong)] mx-1" />
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => setShowGrid(!showGrid)}
          aria-label="Toggle grid"
          title="Grid"
          className={showGrid ? 'ui-accent' : ''}
        >
          <Grid3X3 className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          size="sm"
          variant={animation.playing ? 'secondary' : 'ghost'}
          onClick={toggleWrite}
          aria-label={animation.playing ? 'Stop writing' : 'Play writing'}
          title="Write animation"
        >
          {animation.playing ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          <span className="hidden sm:inline text-xs">Write</span>
        </Button>
        <div className="h-4 w-px bg-[var(--border-strong)] mx-1" />
        <ThemeSelector />
        <Button
          type="button"
          size="sm"
          variant="default"
          onClick={() => toggle('export')}
          className="gap-1"
        >
          <Download className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Export</span>
        </Button>
      </div>
    </header>
  )
}
