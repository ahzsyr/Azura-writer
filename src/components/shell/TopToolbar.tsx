'use client'

import { useRef, useState } from 'react'
import { useEditorStore } from '@/hooks/useEditorStore'
import { Button } from '@/components/ui/button'
import {
  Undo2,
  Redo2,
  Grid3X3,
  Download,
  FilePlus,
  FolderOpen,
  Save,
  Play,
  Square,
} from 'lucide-react'
import {
  parseWriterFile,
  serializeWriterFile,
  toWriterFile,
} from '@/lib/document'
import { autosaveDocument, listRecentProjects, loadAutosavedDocument } from '@/lib/persistence'
import { createRenderContext } from '@/lib/worker/RenderBridge'
import { buildDocumentScene } from '@/lib/rendering/RenderingEngine'
import { downloadBlob, exportScene, type ExportFormat } from '@/lib/export'
import { STYLE_PRESET_LABELS, type StylePresetId } from '@/lib/styles/presets'
import { ThemeSelector } from '@/components/shell/ThemeSelector'

const STYLE_CHIPS: Exclude<StylePresetId, 'custom'>[] = [
  'clean',
  'natural',
  'school',
  'fountain',
  'calligraphy',
  'messy',
]

export function TopToolbar() {
  const doc = useEditorStore((s) => s.document)
  const undo = useEditorStore((s) => s.undo)
  const redo = useEditorStore((s) => s.redo)
  const zoom = useEditorStore((s) => s.zoom)
  const setZoom = useEditorStore((s) => s.setZoom)
  const showGrid = useEditorStore((s) => s.showGrid)
  const setShowGrid = useEditorStore((s) => s.setShowGrid)
  const newDocument = useEditorStore((s) => s.newDocument)
  const setShowTemplatePicker = useEditorStore((s) => s.setShowTemplatePicker)
  const replaceDocument = useEditorStore((s) => s.replaceDocument)
  const setDocName = useEditorStore((s) => s.setDocName)
  const applyStyle = useEditorStore((s) => s.applyStyle)
  const stylePresetId = useEditorStore((s) => s.document.stylePresetId)
  const animation = useEditorStore((s) => s.animation)
  const setAnimation = useEditorStore((s) => s.setAnimation)
  const addBlock = useEditorStore((s) => s.addBlock)
  const addSignatureBlock = useEditorStore((s) => s.addSignatureBlock)
  const addDateBlock = useEditorStore((s) => s.addDateBlock)
  const addWriterBlock = useEditorStore((s) => s.addWriterBlock)
  const saveStatus = useEditorStore((s) => s.saveStatus)
  const setSaveStatus = useEditorStore((s) => s.setSaveStatus)
  const openRef = useRef<HTMLInputElement>(null)
  const [exportOpen, setExportOpen] = useState(false)
  const [addOpen, setAddOpen] = useState(false)
  const [recentOpen, setRecentOpen] = useState(false)
  const [format, setFormat] = useState<ExportFormat>('png')
  const [dpi, setDpi] = useState(300)
  const [busy, setBusy] = useState(false)
  const [recent, setRecent] = useState<
    Array<{ id: string; title: string; modifiedAt: string }>
  >([])

  function onSave() {
    const file = toWriterFile(doc)
    const blob = new Blob([serializeWriterFile(file)], { type: 'application/json' })
    downloadBlob(blob, doc.docName.endsWith('.wrdoc') ? doc.docName : `${doc.docName}.wrdoc`)
    const result = autosaveDocument(doc)
    if (result.ok) setSaveStatus('saved', Date.now())
    else setSaveStatus('unsaved')
  }

  function onSaveAs() {
    const name = window.prompt('Save as', doc.docName.replace(/\.wrdoc$/i, '') || 'Untitled')
    if (!name) return
    const withName = { ...doc, docName: name.endsWith('.wrdoc') ? name : `${name}.wrdoc` }
    setDocName(withName.docName)
    const file = toWriterFile(withName)
    const blob = new Blob([serializeWriterFile(file)], { type: 'application/json' })
    downloadBlob(blob, withName.docName)
    const result = autosaveDocument(withName)
    if (result.ok) setSaveStatus('saved', Date.now())
  }

  function openRecentMenu() {
    setRecent(listRecentProjects())
    setRecentOpen((v) => !v)
  }

  async function onExport() {
    setBusy(true)
    try {
      const ctx = createRenderContext(doc)
      const scene = await buildDocumentScene(ctx)
      const blob = await exportScene(ctx, scene, { format, dpi })
      const ext = format === 'jpg' ? 'jpg' : format
      downloadBlob(blob, `handwriting.${ext}`)
      setExportOpen(false)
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

  return (
    <header className="flex shrink-0 flex-col border-b ui-border ui-chrome">
      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 px-2 sm:px-3 py-1.5 sm:py-2">
        <h1 className="flex items-center gap-2 font-[family-name:var(--font-display)] text-base sm:text-lg tracking-tight leading-none shrink-0">
          {/* eslint-disable-next-line @next/next/no-img-element -- brand mark from public/ */}
          <img
            src={`/favicon.svg?v=${process.env.NEXT_PUBLIC_APP_VERSION ?? '0'}`}
            alt=""
            width={22}
            height={22}
            className="h-[22px] w-[22px] rounded-[5px] shadow-sm"
            draggable={false}
          />
          <span>
            <span className="font-semibold tracking-[0.04em]">AZURA</span>
            <span className="ml-1.5 font-normal ui-muted-fg">Writer</span>
          </span>
        </h1>
        <input
          value={doc.docName}
          onChange={(e) => setDocName(e.target.value)}
          className="ml-0 sm:ml-1 max-w-[110px] sm:max-w-[180px] truncate rounded border border-transparent bg-transparent px-1.5 sm:px-2 py-1 text-xs sm:text-sm ui-muted-fg hover:border-[var(--border-strong)] focus:border-[var(--border-strong)] focus:outline-none"
          aria-label="Document name"
        />
        <div className="flex items-center gap-0.5">
          <Button type="button" size="sm" variant="ghost" onClick={() => setShowTemplatePicker(true)} aria-label="New document" title="New document">
            <FilePlus className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => openRef.current?.click()}
            aria-label="Open"
            title="Open"
          >
            <FolderOpen className="h-3.5 w-3.5" />
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={onSave} aria-label="Save" title="Save">
            <Save className="h-3.5 w-3.5" />
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={onSaveAs} title="Save As">
            Save As
          </Button>
          <div className="relative">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={openRecentMenu}
              aria-label="Recent documents"
              title="Recent"
            >
              Recent
            </Button>
            {recentOpen && (
              <div className="absolute left-0 top-full z-50 mt-1 max-h-64 w-64 overflow-y-auto rounded-lg border ui-border ui-panel-card py-1 shadow-lg">
                {recent.length === 0 && (
                  <p className="px-3 py-2 text-xs ui-muted-fg">No recent projects</p>
                )}
                {recent.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    className="block w-full px-3 py-2 text-left text-sm hover:bg-[var(--panel-muted)]"
                    onClick={() => {
                      const loaded = loadAutosavedDocument(r.id)
                      if (loaded) replaceDocument(loaded)
                      setRecentOpen(false)
                    }}
                  >
                    <div className="truncate font-medium">{r.title}</div>
                    <div className="text-[10px] ui-muted-fg">
                      {new Date(r.modifiedAt).toLocaleString()}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
          <span
            className="hidden sm:inline text-[10px] uppercase tracking-wide ui-muted-fg px-1"
            aria-label="Document save state"
            title="Document save state"
          >
            {saveStatus === 'saved'
              ? 'Saved'
              : saveStatus === 'saving'
                ? 'Saving…'
                : 'Unsaved changes'}
          </span>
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
                replaceDocument({ ...parsed.document, docName: file.name })
                autosaveDocument({ ...parsed.document, docName: file.name })
              } catch (err) {
                console.error(err)
                window.alert('Could not open document. Check that it is a valid .wrdoc file.')
              }
              e.target.value = ''
            }}
          />
        </div>

        <div className="mx-1 hidden h-5 w-px bg-[var(--border-strong)] sm:block" />

        <div className="relative">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => setAddOpen((v) => !v)}
          >
            + Add
          </Button>
          {addOpen && (
            <div className="absolute left-0 top-full z-50 mt-1 w-44 rounded-lg border ui-border ui-panel-card py-1 shadow-lg">
              <button
                type="button"
                className="block w-full px-3 py-2 text-left text-sm hover:bg-[var(--panel-muted)]"
                onClick={() => {
                  addBlock()
                  setAddOpen(false)
                }}
              >
                Text Box
              </button>
              <button
                type="button"
                className="block w-full px-3 py-2 text-left text-sm hover:bg-[var(--panel-muted)]"
                onClick={() => {
                  addWriterBlock()
                  setAddOpen(false)
                }}
              >
                Writer
              </button>
              <button
                type="button"
                className="block w-full px-3 py-2 text-left text-sm hover:bg-[var(--panel-muted)]"
                onClick={() => {
                  addSignatureBlock()
                  setAddOpen(false)
                }}
              >
                Signature
              </button>
              <button
                type="button"
                className="block w-full px-3 py-2 text-left text-sm hover:bg-[var(--panel-muted)]"
                onClick={() => {
                  addDateBlock()
                  setAddOpen(false)
                }}
              >
                Written Date
              </button>
            </div>
          )}
        </div>

        <div className="mx-1 hidden h-5 w-px bg-[var(--border-strong)] md:block" />

        <Button type="button" size="sm" variant="ghost" onClick={undo} aria-label="Undo">
          <Undo2 className="h-3.5 w-3.5" />
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={redo} aria-label="Redo">
          <Redo2 className="h-3.5 w-3.5" />
        </Button>

        <div className="mx-1 hidden h-5 w-px bg-[var(--border-strong)] sm:block" />

        <span className="hidden text-xs tabular-nums ui-muted sm:inline">
          {Math.round(zoom * 100)}%
        </span>
        <Button
          type="button"
          size="sm"
          variant={showGrid ? 'secondary' : 'ghost'}
          onClick={() => setShowGrid(!showGrid)}
          aria-label="Toggle grid"
          title="Grid"
        >
          <Grid3X3 className="h-3.5 w-3.5" />
        </Button>

        <Button
          type="button"
          size="sm"
          variant={animation.playing ? 'secondary' : 'ghost'}
          onClick={toggleWrite}
          aria-label={animation.playing ? 'Stop writing animation' : 'Start writing animation'}
          title="Write animation"
        >
          {animation.playing ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          <span className="hidden sm:inline">Write</span>
        </Button>

        <div className="ml-auto flex items-center gap-1">
          <ThemeSelector />
          <div className="relative">
            <Button
              type="button"
              size="sm"
              variant="default"
              onClick={() => setExportOpen((v) => !v)}
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Export</span>
            </Button>
            {exportOpen && (
              <div className="absolute right-0 top-full z-50 mt-1 w-56 rounded-lg border ui-border ui-panel-card p-3 shadow-lg">
                <label className="mb-1 block text-[11px] ui-muted">Format</label>
                <select
                  className="mb-2 w-full rounded border ui-border-strong ui-panel-card px-2 py-1.5 text-sm"
                  value={format}
                  onChange={(e) => setFormat(e.target.value as ExportFormat)}
                >
                  <option value="svg">SVG</option>
                  <option value="pdf">PDF</option>
                  <option value="png">PNG</option>
                  <option value="jpg">JPG</option>
                </select>
                {(format === 'png' || format === 'jpg') && (
                  <>
                    <label className="mb-1 block text-[11px] ui-muted">Resolution</label>
                    <select
                      className="mb-2 w-full rounded border ui-border-strong ui-panel-card px-2 py-1.5 text-sm"
                      value={dpi}
                      onChange={(e) => setDpi(Number(e.target.value))}
                    >
                      <option value={150}>150 DPI</option>
                      <option value={300}>300 DPI</option>
                      <option value={600}>600 DPI</option>
                    </select>
                  </>
                )}
                <Button type="button" size="sm" className="w-full" disabled={busy} onClick={onExport}>
                  {busy ? 'Exporting…' : 'Export'}
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto border-t ui-border px-2 sm:px-3 py-1.5">
        <span className="mr-1 shrink-0 text-[10px] font-semibold uppercase tracking-wider ui-muted">
          Style
        </span>
        {STYLE_CHIPS.map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => applyStyle(id)}
            className={`shrink-0 rounded-full px-2.5 py-1 text-xs transition-colors ${
              stylePresetId === id
                ? 'ui-accent'
                : 'ui-panel-card ui-muted-fg ring-1 ring-[var(--border-strong)] hover:bg-[var(--panel-muted)]'
            }`}
          >
            {STYLE_PRESET_LABELS[id]}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setZoom(1)}
          className="ml-auto shrink-0 text-[11px] ui-muted hover:text-[var(--foreground)]"
        >
          Reset zoom
        </button>
      </div>
    </header>
  )
}
