'use client'

import { useRef, useState } from 'react'
import { useEditorStore } from '@/hooks/useEditorStore'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { FontSelector } from '@/components/FontSelector/FontSelector'
import { PenSelector } from '@/components/PenSelector/PenSelector'
import { PaperSelector } from '@/components/PaperSelector/PaperSelector'
import { ExportDialog } from '@/components/ExportDialog/ExportDialog'
import { ControlSlider } from '@/components/shell/ControlSlider'
import { Switch } from '@/components/ui/switch'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { MOTION_PRESET_LABELS } from '@/lib/motion/presets'
import type { WritingMotionPreset } from '@/lib/document'
import { normalizeArabicMarks } from '@/lib/document'
import {
  EFFECT_META,
  listAddableEffectTypes,
} from '@/lib/effects/docEffects'
import { color, opacity, pt } from '@/lib/units'
import { AssistantPanel } from '@/components/AssistantPanel/AssistantPanel'
import { TextBoxList } from '@/components/shell/TextBoxList'
import { PageSizeControls } from '@/components/shell/PageSizeControls'
import { CollapsiblePanel } from '@/components/shell/CollapsiblePanel'
import { TemplatesPanel } from '@/components/shell/TemplatesPanel'
import { CsvImportDialog } from '@/components/batch/CsvImportDialog'
import { CsvBatchExportDialog } from '@/components/batch/CsvBatchExportDialog'

function PanelTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-stone-500">
      {children}
    </h2>
  )
}

export function SectionPanel() {
  const section = useEditorStore((s) => s.activeSection)
  const doc = useEditorStore((s) => s.document)
  const setText = useEditorStore((s) => s.setText)
  const setTextDirection = useEditorStore((s) => s.setTextDirection)
  const setLayout = useEditorStore((s) => s.setLayout)
  const setWritingMotion = useEditorStore((s) => s.setWritingMotion)
  const setWritingMotionPreset = useEditorStore((s) => s.setWritingMotionPreset)
  const randomizeMotionSeed = useEditorStore((s) => s.randomizeMotionSeed)
  const updateEffect = useEditorStore((s) => s.updateEffect)
  const addEffect = useEditorStore((s) => s.addEffect)
  const removeEffect = useEditorStore((s) => s.removeEffect)
  const duplicateEffect = useEditorStore((s) => s.duplicateEffect)
  const reorderEffects = useEditorStore((s) => s.reorderEffects)
  const setSelectedEffectId = useEditorStore((s) => s.setSelectedEffectId)
  const selectedEffectId = useEditorStore((s) => s.selectedEffectId)
  const addPage = useEditorStore((s) => s.addPage)
  const removePage = useEditorStore((s) => s.removePage)
  const setActivePage = useEditorStore((s) => s.setActivePage)
  const duplicateActivePage = useEditorStore((s) => s.duplicateActivePage)
  const movePageUp = useEditorStore((s) => s.movePageUp)
  const movePageDown = useEditorStore((s) => s.movePageDown)
  const renamePage = useEditorStore((s) => s.renamePage)
  const setPageLocked = useEditorStore((s) => s.setPageLocked)
  const setPageVisible = useEditorStore((s) => s.setPageVisible)
  const addBlock = useEditorStore((s) => s.addBlock)
  const addSignatureBlock = useEditorStore((s) => s.addSignatureBlock)
  const addDateBlock = useEditorStore((s) => s.addDateBlock)
  const addWriterBlock = useEditorStore((s) => s.addWriterBlock)
  const setBookAuthor = useEditorStore((s) => s.setBookAuthor)
  const setBlockWriter = useEditorStore((s) => s.setBlockWriter)
  const updateDateBlock = useEditorStore((s) => s.updateDateBlock)
  const updateSignatureBlock = useEditorStore((s) => s.updateSignatureBlock)
  const signatureImageRef = useRef<HTMLInputElement>(null)
  const [signatureFileKey, setSignatureFileKey] = useState(0)
  const [importFileKey, setImportFileKey] = useState(0)
  const saveMotionProfile = useEditorStore((s) => s.saveMotionProfile)
  const loadMotionProfile = useEditorStore((s) => s.loadMotionProfile)
  const saveCustomStyle = useEditorStore((s) => s.saveCustomStyle)
  const loadCustomStyle = useEditorStore((s) => s.loadCustomStyle)
  const animation = useEditorStore((s) => s.animation)
  const setAnimation = useEditorStore((s) => s.setAnimation)
  const fileRef = useRef<HTMLInputElement>(null)
  const showGrid = useEditorStore((s) => s.showGrid)
  const setShowGrid = useEditorStore((s) => s.setShowGrid)
  const showRulers = useEditorStore((s) => s.showRulers)
  const setShowRulers = useEditorStore((s) => s.setShowRulers)
  const showSafeArea = useEditorStore((s) => s.showSafeArea)
  const setShowSafeArea = useEditorStore((s) => s.setShowSafeArea)
  const showCenterGuides = useEditorStore((s) => s.showCenterGuides)
  const setShowCenterGuides = useEditorStore((s) => s.setShowCenterGuides)
  const guidePrefs = useEditorStore((s) => s.guidePrefs)
  const setShowMargins = useEditorStore((s) => s.setShowMargins)
  const setSnapEnabled = useEditorStore((s) => s.setSnapEnabled)
  const setGridStepPt = useEditorStore((s) => s.setGridStepPt)
  const setSnapThresholdPt = useEditorStore((s) => s.setSnapThresholdPt)
  const setSafeAreaConfig = useEditorStore((s) => s.setSafeAreaConfig)
  const showThirds = useEditorStore((s) => s.showThirds)
  const setShowThirds = useEditorStore((s) => s.setShowThirds)
  const snapToGrid = useEditorStore((s) => s.snapToGrid)
  const setSnapToGrid = useEditorStore((s) => s.setSnapToGrid)
  const setDocName = useEditorStore((s) => s.setDocName)

  if (section === 'templates') {
    return <TemplatesPanel />
  }

  if (section === 'book') {
    return (
      <div className="space-y-3">
        <PanelTitle>Book</PanelTitle>
        <div className="space-y-1.5">
          <Label className="text-xs">Title</Label>
          <input
            className="w-full rounded-md border border-stone-300 bg-white px-2 py-1.5 text-sm"
            value={doc.book?.title ?? doc.docName.replace(/\.wrdoc$/i, '')}
            onChange={(e) => {
              const title = e.target.value
              setDocName(title.endsWith('.wrdoc') ? title : `${title}.wrdoc`)
            }}
            placeholder="Untitled"
          />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Author / default writer</Label>
          <input
            className="w-full rounded-md border border-stone-300 bg-white px-2 py-1.5 text-sm"
            value={doc.book?.author ?? ''}
            onChange={(e) => setBookAuthor(e.target.value)}
            placeholder="Writer"
          />
        </div>
        <p className="text-[11px] text-stone-400">Pages and Layers are in the right panel →</p>
      </div>
    )
  }

  if (section === 'elements') {
    return (
      <div className="space-y-3">
        <PanelTitle>Elements</PanelTitle>
        <p className="text-xs text-stone-500">Add blocks to the active page.</p>
        <div className="grid grid-cols-1 gap-1.5">
          <Button type="button" variant="outline" onClick={addBlock}>
            + Text
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => addSignatureBlock('Signature', 'natural')}
          >
            + Signature
          </Button>
          <Button type="button" variant="outline" onClick={() => addDateBlock()}>
            + Date
          </Button>
          <Button type="button" variant="outline" onClick={() => addWriterBlock()}>
            + Writer
          </Button>
        </div>
        <p className="text-[11px] text-stone-400">Layers are in the right panel →</p>
      </div>
    )
  }

  if (section === 'view') {
    return (
      <div className="space-y-4 pb-4">
        <PanelTitle>View</PanelTitle>

        {/* Guide visibility */}
        <div className="space-y-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] ui-muted">Guides</p>
          <label className="flex items-center justify-between gap-2 text-sm">
            <span>Rulers</span>
            <Switch checked={showRulers} onCheckedChange={setShowRulers} />
          </label>
          <label className="flex items-center justify-between gap-2 text-sm">
            <span>Grid</span>
            <Switch checked={showGrid} onCheckedChange={setShowGrid} />
          </label>
          <label className="flex items-center justify-between gap-2 text-sm">
            <span>Center</span>
            <Switch checked={showCenterGuides} onCheckedChange={setShowCenterGuides} />
          </label>
          <label className="flex items-center justify-between gap-2 text-sm">
            <span>Thirds</span>
            <Switch checked={showThirds} onCheckedChange={setShowThirds} />
          </label>
          <label className="flex items-center justify-between gap-2 text-sm">
            <span>Safe area</span>
            <Switch checked={showSafeArea} onCheckedChange={setShowSafeArea} />
          </label>
          <label className="flex items-center justify-between gap-2 text-sm">
            <span>Margins</span>
            <Switch checked={guidePrefs.showMargins} onCheckedChange={setShowMargins} />
          </label>
        </div>

        {/* Grid step */}
        {showGrid && (
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] ui-muted">Grid Step</p>
            <div className="flex flex-wrap gap-1.5">
              {[4, 8, 12, 24].map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`rounded px-2.5 py-1 text-xs border ui-border ${guidePrefs.gridStepPt === s ? 'ui-accent-bg ui-accent-text' : 'ui-chrome hover:bg-[var(--panel-card)]'}`}
                  onClick={() => setGridStepPt(s)}
                >
                  {s} pt
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Snap */}
        <div className="space-y-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] ui-muted">Snap</p>
          <label className="flex items-center justify-between gap-2 text-sm">
            <span>Smart snap</span>
            <Switch checked={guidePrefs.snapEnabled} onCheckedChange={setSnapEnabled} />
          </label>
          <label className="flex items-center justify-between gap-2 text-sm">
            <span>Snap to grid</span>
            <Switch checked={snapToGrid} onCheckedChange={setSnapToGrid} />
          </label>
          {guidePrefs.snapEnabled && (
            <div className="flex items-center justify-between gap-2 text-sm">
              <span>Threshold</span>
              <div className="flex items-center gap-1.5">
                {[2, 4, 8].map((t) => (
                  <button
                    key={t}
                    type="button"
                    className={`rounded px-2 py-0.5 text-xs border ui-border ${guidePrefs.snapThresholdPt === t ? 'ui-accent-bg ui-accent-text' : 'ui-chrome hover:bg-[var(--panel-card)]'}`}
                    onClick={() => setSnapThresholdPt(t)}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Safe area config */}
        {showSafeArea && (
          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] ui-muted">Safe Area</p>
            <div className="flex gap-1.5">
              <button
                type="button"
                className={`flex-1 rounded py-1 text-xs border ui-border ${guidePrefs.safeArea.mode === 'preset' ? 'ui-accent-bg ui-accent-text' : 'ui-chrome hover:bg-[var(--panel-card)]'}`}
                onClick={() => setSafeAreaConfig({ ...guidePrefs.safeArea, mode: 'preset' })}
              >
                Preset
              </button>
              <button
                type="button"
                className={`flex-1 rounded py-1 text-xs border ui-border ${guidePrefs.safeArea.mode === 'custom' ? 'ui-accent-bg ui-accent-text' : 'ui-chrome hover:bg-[var(--panel-card)]'}`}
                onClick={() => setSafeAreaConfig({ ...guidePrefs.safeArea, mode: 'custom' })}
              >
                Custom
              </button>
            </div>
            {guidePrefs.safeArea.mode === 'custom' && (
              <div className="grid grid-cols-2 gap-x-2 gap-y-1.5">
                {(['top', 'right', 'bottom', 'left'] as const).map((side) => {
                  const v = guidePrefs.safeArea.insetPt?.[side] ?? 0
                  return (
                    <label key={side} className="flex flex-col gap-0.5">
                      <span className="text-[10px] ui-muted capitalize">{side}</span>
                      <input
                        type="number"
                        className="w-full rounded border ui-border bg-transparent px-2 py-1 text-xs"
                        value={Math.round(v)}
                        min={0}
                        max={300}
                        step={1}
                        onChange={(e) => {
                          const n = Number(e.target.value)
                          setSafeAreaConfig({
                            ...guidePrefs.safeArea,
                            mode: 'custom',
                            insetPt: {
                              top: pt(Number(guidePrefs.safeArea.insetPt?.top ?? 0)),
                              right: pt(Number(guidePrefs.safeArea.insetPt?.right ?? 0)),
                              bottom: pt(Number(guidePrefs.safeArea.insetPt?.bottom ?? 0)),
                              left: pt(Number(guidePrefs.safeArea.insetPt?.left ?? 0)),
                              [side]: pt(n),
                            },
                          })
                        }}
                      />
                    </label>
                  )
                })}
              </div>
            )}
            {guidePrefs.safeArea.mode === 'preset' && (
              <button
                type="button"
                className="w-full rounded py-1 text-xs border ui-border ui-chrome hover:bg-[var(--panel-card)]"
                onClick={() => setSafeAreaConfig({ mode: 'preset', insetFraction: 0.06 })}
              >
                Reset to default (6%)
              </button>
            )}
          </div>
        )}
      </div>
    )
  }

  if (section === 'project') {
    return (
      <div className="space-y-3">
        <PanelTitle>Project</PanelTitle>
        <p className="text-xs text-stone-500">
          Save and open from the toolbar (⌘S / ⌘O). Autosave keeps a local recovery copy.
        </p>
        <div className="space-y-1.5">
          <Label className="text-xs">Document name</Label>
          <input
            className="w-full rounded-md border border-stone-300 bg-white px-2 py-1.5 text-sm"
            value={doc.docName ?? ''}
            onChange={(e) => setDocName(e.target.value)}
          />
        </div>
        <Button
          type="button"
          variant="outline"
          className="w-full"
          onClick={() =>
            document.querySelector<HTMLInputElement>('[data-azura-file-open]')?.click()
          }
        >
          Open…
        </Button>
      </div>
    )
  }

  if (section === 'text') {
    const dir = doc.textDirection ?? 'rtl'
    return (
      <div className="space-y-3">
        <PanelTitle>Text</PanelTitle>
        <textarea
          dir={dir}
          lang={dir === 'rtl' ? 'ar' : 'en'}
          value={doc.text ?? ''}
          onChange={(e) => setText(e.target.value)}
          rows={10}
          spellCheck={false}
          className="w-full resize-y rounded-md border border-stone-300 bg-white p-3 text-base leading-relaxed shadow-sm focus:outline-none focus:ring-2 focus:ring-stone-400"
          style={{
            direction: dir,
            textAlign: dir === 'rtl' ? 'right' : 'left',
            unicodeBidi: 'isolate',
          }}
          placeholder={dir === 'rtl' ? 'اكتب نصاً عربياً...' : 'Type your text…'}
        />
        <div className="flex items-center justify-between gap-2 text-xs text-stone-500">
          <span>{doc.text.length} characters</span>
          <div className="flex overflow-hidden rounded-md border border-stone-300">
            <button
              type="button"
              className={`px-2.5 py-1 ${dir === 'rtl' ? 'bg-stone-800 text-white' : 'bg-white text-stone-600'}`}
              onClick={() => setTextDirection('rtl')}
            >
              RTL
            </button>
            <button
              type="button"
              className={`px-2.5 py-1 ${dir === 'ltr' ? 'bg-stone-800 text-white' : 'bg-white text-stone-600'}`}
              onClick={() => setTextDirection('ltr')}
            >
              LTR
            </button>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={async () => {
              try {
                const t = await navigator.clipboard.readText()
                setText(t)
              } catch {
                /* ignore */
              }
            }}
          >
            Paste
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => fileRef.current?.click()}>
            Import TXT
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setText('')}>
            Clear
          </Button>
          <input
            key={importFileKey}
            ref={fileRef}
            type="file"
            accept=".txt,text/plain"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              if (!f) return
              setText(await f.text())
              setImportFileKey((k) => k + 1)
            }}
          />
        </div>
        <ControlSlider
          label="Size"
          value={doc.layout.fontSize as number}
          min={10}
          max={48}
          step={1}
          display={`${doc.layout.fontSize} pt`}
          onChange={(v) => setLayout({ fontSize: pt(v) })}
        />
        <div className="flex flex-wrap gap-1.5">
          <Button type="button" size="sm" variant="outline" onClick={addBlock}>
            + Text Box
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => addSignatureBlock('Signature', 'natural')}
          >
            + Signature
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => addDateBlock()}>
            + Written Date
          </Button>
        </div>

        <CollapsiblePanel title="Text boxes" storageKey="azura:sp:textboxes" defaultOpen={true}>
          <TextBoxList />
        </CollapsiblePanel>

        {(() => {
          const active = doc.blocks.find((b) => b.id === doc.activeBlockId)
          if (active?.type === 'signature') {
            return (
              <div className="space-y-2 rounded-md border border-stone-200 bg-white p-3">
                <PanelTitle>Signature</PanelTitle>
                <p className="text-[11px] text-stone-500">
                  Upload a photo or SVG of a handwritten signature, or keep typing a name
                  for ink handwriting.
                </p>
                <input
                  key={signatureFileKey}
                  ref={signatureImageRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml,.png,.jpg,.jpeg,.webp,.svg"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0]
                    if (!file) return
                    try {
                      const { loadSignatureImageFile } = await import(
                        '@/lib/signature/loadSignatureImage'
                      )
                      const loaded = await loadSignatureImageFile(file)
                      updateSignatureBlock(active.id, loaded)
                    } catch (err) {
                      console.error(err)
                      window.alert(
                        err instanceof Error
                          ? err.message
                          : 'Could not load signature image',
                      )
                    } finally {
                      setSignatureFileKey((k) => k + 1)
                    }
                  }}
                />
                <Label className="text-xs">Typed name</Label>
                <input
                  className="w-full rounded border border-stone-300 px-2 py-1.5 text-sm"
                  value={active.text ?? ''}
                  onChange={(e) =>
                    updateSignatureBlock(active.id, { text: e.target.value })
                  }
                  placeholder="Signature"
                />
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => signatureImageRef.current?.click()}
                  >
                    {active.imageUrl ? 'Replace photo / SVG' : 'Upload photo / SVG'}
                  </Button>
                  {active.imageUrl ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        updateSignatureBlock(active.id, {
                          imageUrl: null,
                          imageMime: null,
                          imageNaturalWidth: null,
                          imageNaturalHeight: null,
                        })
                      }
                    >
                      Clear image
                    </Button>
                  ) : null}
                </div>
                {active.imageUrl ? (
                  <>
                    <div className="overflow-hidden rounded border border-stone-200 bg-stone-50 p-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={active.imageUrl}
                        alt="Signature preview"
                        className="mx-auto max-h-24 max-w-full object-contain"
                      />
                    </div>
                    <ControlSlider
                      label="Display width"
                      min={48}
                      max={360}
                      step={2}
                      value={active.imageWidthPt ?? 160}
                      display={`${Math.round(active.imageWidthPt ?? 160)} pt`}
                      onChange={(v) =>
                        updateSignatureBlock(active.id, { imageWidthPt: v })
                      }
                    />
                  </>
                ) : null}
              </div>
            )
          }
          if (active?.type !== 'date') return null
          return (
            <div className="space-y-2 rounded-md border border-stone-200 bg-white p-3">
              <PanelTitle>Written Date</PanelTitle>
              <Label className="text-xs">Date</Label>
              <input
                type="date"
                className="w-full rounded border border-stone-300 px-2 py-1.5 text-sm"
                value={active.date ?? ''}
                onChange={(e) =>
                  updateDateBlock(active.id, { date: e.target.value, dateSource: 'fixed' })
                }
              />
              <Label className="text-xs">Format</Label>
              <Select
                value={active.format ?? 'DD MMMM YYYY'}
                onValueChange={(v) =>
                  updateDateBlock(active.id, {
                    format: v as import('@/lib/document').DateFormat,
                  })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="DD MMMM YYYY">03 August 2026</SelectItem>
                  <SelectItem value="D MMMM YYYY">3 August 2026</SelectItem>
                  <SelectItem value="DD/MM/YYYY">03/08/2026</SelectItem>
                  <SelectItem value="DD-MM-YYYY">03-08-2026</SelectItem>
                  <SelectItem value="MMMM D, YYYY">August 3, 2026</SelectItem>
                  <SelectItem value="D MMM YYYY">3 Aug 2026</SelectItem>
                  <SelectItem value="Arabic">Arabic numerals</SelectItem>
                </SelectContent>
              </Select>
              <div className="flex gap-2 text-xs">
                <button
                  type="button"
                  className={`rounded px-2 py-1 ${
                    active.dateSource === 'fixed' ? 'bg-stone-800 text-white' : 'bg-stone-100'
                  }`}
                  onClick={() => updateDateBlock(active.id, { dateSource: 'fixed' })}
                >
                  Fixed date
                </button>
                <button
                  type="button"
                  className={`rounded px-2 py-1 ${
                    active.dateSource === 'today' ? 'bg-stone-800 text-white' : 'bg-stone-100'
                  }`}
                  onClick={() => updateDateBlock(active.id, { dateSource: 'today' })}
                >
                  Today&apos;s date
                </button>
              </div>
            </div>
          )
        })()}
        <AssistantPanel />
      </div>
    )
  }

  if (section === 'pages') {
    const activePage = doc.pages.find((p) => p.id === doc.activePageId)
    const activeBlock = doc.blocks.find((b) => b.id === doc.activeBlockId)
    return (
      <div className="space-y-3">
        <PanelTitle>Pages</PanelTitle>
        <div className="space-y-1">
          {doc.pages.map((p, idx) => (
            <div
              key={p.id}
              className={`rounded-md px-2 py-2 text-sm ${
                doc.activePageId === p.id ? 'bg-stone-800 text-white' : 'bg-white ring-1 ring-stone-200'
              }`}
            >
              <button
                type="button"
                className="flex w-full items-center justify-between gap-2 text-left"
                onClick={() => setActivePage(p.id)}
              >
                <span className="truncate">
                  {p.locked ? '[L] ' : ''}
                  {p.visible === false ? '[H] ' : ''}
                  {p.pageNumber}. {p.name}
                </span>
              </button>
              {doc.activePageId === p.id && (
                <div className="mt-2 flex flex-wrap gap-1">
                  <input
                    className={`min-w-0 flex-1 rounded border px-1.5 py-0.5 text-xs ${
                      doc.activePageId === p.id
                        ? 'border-white/30 bg-white/10 text-white'
                        : 'border-stone-300'
                    }`}
                    value={p.name ?? ''}
                    onChange={(e) => renamePage(p.id, e.target.value)}
                    aria-label="Rename page"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-6 px-1.5 text-[10px]"
                    onClick={() => movePageUp(p.id)}
                    disabled={idx === 0}
                  >
                    Up
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-6 px-1.5 text-[10px]"
                    onClick={() => movePageDown(p.id)}
                    disabled={idx === doc.pages.length - 1}
                  >
                    Down
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-6 px-1.5 text-[10px]"
                    onClick={() => setPageLocked(p.id, !p.locked)}
                  >
                    {p.locked ? 'Unlock' : 'Lock'}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-6 px-1.5 text-[10px]"
                    onClick={() => setPageVisible(p.id, p.visible === false)}
                  >
                    {p.visible === false ? 'Show' : 'Hide'}
                  </Button>
                  {doc.pages.length > 1 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-6 px-1.5 text-[10px]"
                      onClick={() => removePage(p.id)}
                    >
                      Remove
                    </Button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-1">
          <Button type="button" size="sm" variant="outline" onClick={addPage}>
            + Page
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={duplicateActivePage}>
            Duplicate page
          </Button>
        </div>
        {activePage?.locked && (
          <p className="text-xs text-amber-700">This page is locked — block edits are disabled.</p>
        )}
        <TextBoxList />
        {activeBlock && (
          <div className="space-y-1">
            <Label className="text-xs">Block writer</Label>
            <input
              className="w-full rounded-md border border-stone-300 bg-white px-2 py-1.5 text-sm"
              value={activeBlock.writer ?? ''}
              onChange={(e) => setBlockWriter(activeBlock.id, e.target.value)}
              placeholder={doc.book?.defaults?.writerName ?? 'Writer'}
            />
          </div>
        )}
      </div>
    )
  }

  if (section === 'font') {
    return (
      <div className="space-y-3">
        <PanelTitle>Font</PanelTitle>
        <FontSelector />
        <ControlSlider
          label="Size"
          value={doc.layout.fontSize as number}
          min={10}
          max={48}
          step={1}
          display={`${doc.layout.fontSize} pt`}
          onChange={(v) => setLayout({ fontSize: pt(v) })}
        />
        {doc.stylePresets.length > 0 && (
          <div className="space-y-1">
            <Label>Saved styles</Label>
            {doc.stylePresets.map((p) => (
              <Button
                key={p.id}
                type="button"
                size="sm"
                variant="outline"
                className="w-full justify-start"
                onClick={() => loadCustomStyle(p.id)}
              >
                {p.name}
              </Button>
            ))}
          </div>
        )}
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="w-full"
          onClick={() => {
            const name = window.prompt('Style name')
            if (name) saveCustomStyle(name)
          }}
        >
          Save current as style
        </Button>
      </div>
    )
  }

  if (section === 'pen') {
    const marks = normalizeArabicMarks(doc.layout.arabicMarks)
    const setMarks = (partial: Partial<typeof marks>) =>
      setLayout({ arabicMarks: normalizeArabicMarks({ ...marks, ...partial }) })
    return (
      <div className="space-y-3">
        <PanelTitle>Pen</PanelTitle>
        <PenSelector />
        <ControlSlider
          label="Pen pressure"
          value={doc.layout.penPressure}
          min={0}
          max={1}
          step={0.01}
          display={`${Math.round(doc.layout.penPressure * 100)}%`}
          onChange={(v) => setLayout({ penPressure: v })}
        />
        <div className="space-y-1">
          <Label>{marks.enabled ? 'Letter color' : 'Ink color'}</Label>
          <input
            type="color"
            value={(doc.layout.inkColor as string) || '#1c1917'}
            onChange={(e) => setLayout({ inkColor: color(e.target.value) })}
            className="h-9 w-full cursor-pointer rounded border border-stone-300"
          />
        </div>
        <div className="space-y-3 border-t border-stone-200 pt-3">
          <div className="flex items-center justify-between gap-2">
            <PanelTitle>Arabic Marks</PanelTitle>
            <Switch
              checked={marks.enabled}
              onCheckedChange={(v) => setMarks({ enabled: v })}
            />
          </div>
          <p className="text-[11px] leading-snug text-stone-500">
            Color diacritics (Harakat) separately from letters
          </p>
          {marks.enabled && (
            <>
              <div className="space-y-1">
                <Label>Diacritic color</Label>
                <input
                  type="color"
                  value={(marks.color as string) || '#1c1917'}
                  onChange={(e) => setMarks({ color: color(e.target.value) })}
                  className="h-9 w-full cursor-pointer rounded border border-stone-300"
                />
              </div>
              <ControlSlider
                label="Diacritic opacity"
                value={marks.opacity}
                min={0}
                max={1}
                step={0.01}
                display={`${Math.round(marks.opacity * 100)}%`}
                onChange={(v) => setMarks({ opacity: v })}
              />
              <div className="flex items-center justify-between gap-2">
                <Label>Match ink effects</Label>
                <Switch
                  checked={marks.inheritEffects}
                  onCheckedChange={(v) => setMarks({ inheritEffects: v })}
                />
              </div>
            </>
          )}
        </div>
      </div>
    )
  }

  if (section === 'motion') {
    const m = doc.writingMotion
    return (
      <div className="space-y-3">
        <PanelTitle>Motion</PanelTitle>

        <CollapsiblePanel title="Writing motion" storageKey="azura:sp:motion-params" defaultOpen={true}>
          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between">
              <Label className="text-xs">Enabled</Label>
              <Switch
                checked={m.enabled}
                onCheckedChange={(v) => {
                  if (v) {
                    const preset = m.preset === 'none' ? 'natural' : m.preset
                    setWritingMotionPreset(preset === 'custom' ? 'natural' : preset)
                  } else {
                    setWritingMotion({ enabled: false, preset: 'none' })
                  }
                }}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Preset</Label>
              <Select
                value={m.preset}
                onValueChange={(v) => setWritingMotionPreset(v as WritingMotionPreset)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(MOTION_PRESET_LABELS) as WritingMotionPreset[]).map((id) => (
                    <SelectItem key={id} value={id}>
                      {MOTION_PRESET_LABELS[id]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <ControlSlider label="Amount" value={m.amount} min={0} max={1} step={0.01} display={`${Math.round(m.amount * 100)}%`} onChange={(v) => setWritingMotion({ amount: v })} />
            <ControlSlider label="Baseline drift" value={m.baselineDrift} min={0} max={1} step={0.01} display={`${Math.round(m.baselineDrift * 100)}%`} onChange={(v) => setWritingMotion({ baselineDrift: v })} />
            <ControlSlider label="Letter rotation" value={m.rotationVariation} min={0} max={1} step={0.01} display={`${Math.round(m.rotationVariation * 100)}%`} onChange={(v) => setWritingMotion({ rotationVariation: v })} />
            <ControlSlider label="Letter scale" value={m.scaleVariation} min={0} max={1} step={0.01} display={`${Math.round(m.scaleVariation * 100)}%`} onChange={(v) => setWritingMotion({ scaleVariation: v })} />
            <ControlSlider label="Spacing" value={m.spacingVariation} min={0} max={1} step={0.01} display={`${Math.round(m.spacingVariation * 100)}%`} onChange={(v) => setWritingMotion({ spacingVariation: v })} />
            <ControlSlider label="Pressure" value={m.pressureVariation} min={0} max={1} step={0.01} display={`${Math.round(m.pressureVariation * 100)}%`} onChange={(v) => setWritingMotion({ pressureVariation: v })} />
            <ControlSlider label="Frequency" value={m.frequency} min={0.2} max={2} step={0.05} onChange={(v) => setWritingMotion({ frequency: v })} />
            <ControlSlider label="Seed" value={m.seed} min={1} max={9999} step={1} display={String(m.seed)} onChange={(v) => setWritingMotion({ seed: Math.round(v), preset: m.preset })} />
            <Button type="button" size="sm" variant="outline" className="w-full" onClick={randomizeMotionSeed}>Randomize seed</Button>
            {doc.motionProfiles.length > 0 && (
              <div className="space-y-1">
                {doc.motionProfiles.map((p) => (
                  <Button key={p.id} type="button" size="sm" variant="ghost" className="w-full justify-start" onClick={() => loadMotionProfile(p.id)}>{p.name}</Button>
                ))}
              </div>
            )}
            <Button type="button" size="sm" variant="ghost" className="w-full" onClick={() => { const name = window.prompt('Motion profile name'); if (name) saveMotionProfile(name) }}>Save motion profile</Button>
          </div>
        </CollapsiblePanel>

        <CollapsiblePanel title="Writing animation" storageKey="azura:sp:motion-anim" defaultOpen={false}>
          <div className="space-y-2 pt-1">
            <ControlSlider label="Speed" value={animation.speed} min={0.25} max={3} step={0.05} display={`${animation.speed.toFixed(2)}×`} onChange={(v) => setAnimation({ speed: v })} />
            <label className="flex items-center justify-between text-xs"><span>Pause between lines</span><Switch checked={animation.pauseBetweenLines} onCheckedChange={(v) => setAnimation({ pauseBetweenLines: v })} /></label>
            <label className="flex items-center justify-between text-xs"><span>Natural pauses</span><Switch checked={animation.naturalPauses} onCheckedChange={(v) => setAnimation({ naturalPauses: v })} /></label>
            <div className="space-y-1">
              <Label className="text-xs">Harakat order</Label>
              <Select
                value={animation.diacriticMode ?? 'afterLetters'}
                onValueChange={(v) =>
                  setAnimation({ diacriticMode: v as 'afterLetters' | 'withCharacter' })
                }
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="afterLetters">Diacritic order (letters first)</SelectItem>
                  <SelectItem value="withCharacter">Character order (with letters)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <ControlSlider label="Harakat delay" value={animation.diacriticDelay ?? 0.3} min={0} max={1} step={0.05} display={`${(animation.diacriticDelay ?? 0.3).toFixed(2)}`} onChange={(v) => setAnimation({ diacriticDelay: v })} onCommit={(v) => setAnimation({ diacriticDelay: v })} />
            <ControlSlider label="Letter delay" value={animation.letterDelay ?? 0} min={0} max={2} step={0.05} display={`${(animation.letterDelay ?? 0).toFixed(2)}`} onChange={(v) => setAnimation({ letterDelay: v })} onCommit={(v) => setAnimation({ letterDelay: v })} />
            <ControlSlider label="Word pause" value={animation.wordPause ?? 1} min={0.2} max={4} step={0.1} display={`${(animation.wordPause ?? 1).toFixed(1)}×`} onChange={(v) => setAnimation({ wordPause: v })} onCommit={(v) => setAnimation({ wordPause: v })} />
            <ControlSlider label="Line pause" value={animation.linePause ?? 1} min={0.2} max={6} step={0.1} display={`${(animation.linePause ?? 1).toFixed(1)}×`} onChange={(v) => setAnimation({ linePause: v })} onCommit={(v) => setAnimation({ linePause: v })} />
            <ControlSlider label="Acceleration" value={animation.acceleration ?? 0} min={0} max={1} step={0.05} display={`${Math.round((animation.acceleration ?? 0) * 100)}%`} onChange={(v) => setAnimation({ acceleration: v })} onCommit={(v) => setAnimation({ acceleration: v })} />
            <ControlSlider label="Rhythm variation" value={animation.naturalVariation ?? 0.15} min={0} max={1} step={0.05} display={`${Math.round((animation.naturalVariation ?? 0.15) * 100)}%`} onChange={(v) => setAnimation({ naturalVariation: v })} onCommit={(v) => setAnimation({ naturalVariation: v })} />
          </div>
        </CollapsiblePanel>
      </div>
    )
  }

  if (section === 'effects') {
    return (
      <div className="space-y-3">
        <PanelTitle>Ink Effects</PanelTitle>
        <div className="space-y-2">
          {doc.effects.map((fx, index) => {
            const meta = EFFECT_META[fx.type] ?? { label: fx.type, description: '' }
            const selected = selectedEffectId === fx.id
            return (
              <div
                key={fx.id}
                className={`rounded-lg border bg-white p-2.5 ${
                  selected ? 'border-stone-800' : 'border-stone-200'
                }`}
                onClick={() => setSelectedEffectId(fx.id)}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-medium text-stone-800">{meta.label}</div>
                    <div className="text-[11px] text-stone-500">{meta.description}</div>
                  </div>
                  <Switch
                    checked={fx.enabled}
                    onCheckedChange={(v) => updateEffect(fx.id, { enabled: v })}
                  />
                </div>
                {fx.enabled && (
                  <div className="mt-2">
                    <ControlSlider
                      label="Intensity"
                      value={fx.amount}
                      min={0}
                      max={1}
                      step={0.01}
                      display={`${Math.round(fx.amount * 100)}%`}
                      onChange={(v) => updateEffect(fx.id, { amount: v })}
                    />
                  </div>
                )}
                <div className="mt-2 flex gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={index === 0}
                    onClick={(e) => {
                      e.stopPropagation()
                      reorderEffects(index, index - 1)
                    }}
                  >
                    ↑
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={index === doc.effects.length - 1}
                    onClick={(e) => {
                      e.stopPropagation()
                      reorderEffects(index, index + 1)
                    }}
                  >
                    ↓
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={(e) => {
                      e.stopPropagation()
                      duplicateEffect(fx.id)
                    }}
                  >
                    Duplicate
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={(e) => {
                      e.stopPropagation()
                      removeEffect(fx.id)
                    }}
                  >
                    Remove
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
        <Select onValueChange={(type) => addEffect(type)}>
          <SelectTrigger>
            <SelectValue placeholder="+ Add Effect" />
          </SelectTrigger>
          <SelectContent>
            {listAddableEffectTypes().map((type) => (
              <SelectItem key={type} value={type}>
                {EFFECT_META[type]?.label ?? type}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <ControlSlider
          label="Writing speed"
          value={doc.layout.writingSpeed}
          min={0}
          max={1}
          step={0.01}
          display={`${Math.round(doc.layout.writingSpeed * 100)}%`}
          onChange={(v) => setLayout({ writingSpeed: v })}
        />
      </div>
    )
  }

  if (section === 'paper') {
    return (
      <div className="space-y-3">
        <PanelTitle>Paper</PanelTitle>
        <PaperSelector />
      </div>
    )
  }

  if (section === 'layout') {
    return (
      <div className="space-y-3">
        <PanelTitle>Page</PanelTitle>
        <PageSizeControls />
        <PanelTitle>Layout</PanelTitle>
        <ControlSlider
          label="Letter spacing"
          value={doc.layout.letterSpacing as number}
          min={-2}
          max={8}
          step={0.1}
          onChange={(v) => setLayout({ letterSpacing: pt(v) })}
        />
        <ControlSlider
          label="Line spacing"
          value={doc.layout.lineSpacing}
          min={1}
          max={2.5}
          step={0.05}
          onChange={(v) => setLayout({ lineSpacing: v })}
        />
        <ControlSlider
          label="Margins"
          value={doc.layout.margins.top as number}
          min={24}
          max={96}
          step={1}
          onChange={(v) =>
            setLayout({
              margins: { top: pt(v), right: pt(v), bottom: pt(v), left: pt(v) },
            })
          }
        />
        <ControlSlider
          label="Opacity"
          value={doc.layout.opacity as number}
          min={0.3}
          max={1}
          step={0.01}
          onChange={(v) => setLayout({ opacity: opacity(v) })}
        />
      </div>
    )
  }

  if (section === 'export') {
    return (
      <div className="space-y-3">
        <PanelTitle>Export</PanelTitle>
        <ExportDialog />
        <div className="border-t ui-border pt-3 space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-stone-500">Batch / CSV</p>
          <CsvImportDialog />
          <CsvBatchExportDialog />
        </div>
      </div>
    )
  }

  if (section === 'print') {
    return (
      <div className="space-y-3">
        <PanelTitle>Print</PanelTitle>
        <p className="text-sm text-stone-500">
          Opens a print-optimized page with the current handwriting.
        </p>
        <Button
          type="button"
          className="w-full"
          onClick={() => window.open('/print', '_blank')}
        >
          Open print view
        </Button>
      </div>
    )
  }

  return null
}
