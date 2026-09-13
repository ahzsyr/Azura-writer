'use client'

import { useRef } from 'react'
import { useEditorStore } from '@/hooks/useEditorStore'
import { ControlSlider } from '@/components/shell/ControlSlider'
import { snapToGridStep } from '@/lib/guides'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { pt, ptToMm } from '@/lib/units'
import { EFFECT_META } from '@/lib/effects/docEffects'
import { PAPER_PRESETS } from '@/lib/paper/Engine'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { PageSizeControls } from '@/components/shell/PageSizeControls'
import { getPenPreset, PEN_PRESETS } from '@/lib/pens/registry'
import { placementForRole, type PlacementRole } from '@/lib/document/placement'
import { isBlockModifiedFromOrigin } from '@/lib/document/template'

export function Inspector({ embedded = false }: { embedded?: boolean }) {
  const target = useEditorStore((s) => s.selectionTarget)
  const selected = useEditorStore((s) => s.selectedBlock)
  const selectedBlockIds = useEditorStore((s) => s.selectedBlockIds)
  const doc = useEditorStore((s) => s.document)
  const setBlockTransform = useEditorStore((s) => s.setBlockTransform)
  const beginBlockTransform = useEditorStore((s) => s.beginBlockTransform)
  const commitBlockTransform = useEditorStore((s) => s.commitBlockTransform)
  const setLayout = useEditorStore((s) => s.setLayout)
  const setTextRole = useEditorStore((s) => s.setTextRole)
  const setPaperId = useEditorStore((s) => s.setPaperId)
  const setPenId = useEditorStore((s) => s.setPenId)
  const selectedEffectId = useEditorStore((s) => s.selectedEffectId)
  const updateEffect = useEditorStore((s) => s.updateEffect)
  const inkBounds = useEditorStore((s) => s.inkBounds)
  const syncSelectedStyle = useEditorStore((s) => s.syncSelectedStyle)
  const guidePrefs = useEditorStore((s) => s.guidePrefs)
  const setSyncSelectedStyle = useEditorStore((s) => s.setSyncSelectedStyle)
  const applyStyleToSelection = useEditorStore((s) => s.applyStyleToSelection)
  const applyMotionToSelection = useEditorStore((s) => s.applyMotionToSelection)
  const applyEffectsToSelection = useEditorStore((s) => s.applyEffectsToSelection)
  const applyEverythingToSelection = useEditorStore((s) => s.applyEverythingToSelection)
  const copyStyle = useEditorStore((s) => s.copyStyle)
  const pasteStyle = useEditorStore((s) => s.pasteStyle)
  const alignSelected = useEditorStore((s) => s.alignSelected)
  const distributeSelected = useEditorStore((s) => s.distributeSelected)
  const updateDateBlock = useEditorStore((s) => s.updateDateBlock)
  const updateSignatureBlock = useEditorStore((s) => s.updateSignatureBlock)
  const setBlockWriter = useEditorStore((s) => s.setBlockWriter)
  const resetBlockToTemplateOrigin = useEditorStore((s) => s.resetBlockToTemplateOrigin)
  const resetSelectedBlocksToTemplateOrigin = useEditorStore(
    (s) => s.resetSelectedBlocksToTemplateOrigin,
  )
  const signatureImageRef = useRef<HTMLInputElement>(null)

  const effect = doc.effects.find((e) => e.id === selectedEffectId)
  const multi = selectedBlockIds.length > 1
  const activeBlock = doc.blocks.find((b) => b.id === doc.activeBlockId)
  const selectedBlocks = doc.blocks.filter((b) => selectedBlockIds.includes(b.id))
  const templateBlocks = selectedBlocks.length
    ? selectedBlocks.filter((b) => b.templateOrigin)
    : activeBlock?.templateOrigin
      ? [activeBlock]
      : []
  const templateModified = templateBlocks.some(isBlockModifiedFromOrigin)
  const blockType = activeBlock?.type ?? 'text'

  const shell = embedded
    ? 'flex w-full flex-col ui-chrome'
    : 'flex w-[240px] xl:w-[260px] shrink-0 flex-col border-l ui-border ui-chrome'
  // When embedded in a scrollable dock, content should not try to take remaining height
  const contentClass = embedded ? 'space-y-4 p-4' : 'flex-1 space-y-4 overflow-y-auto p-4'

  function onTransformChange(partial: Parameters<typeof setBlockTransform>[0]) {
    beginBlockTransform()
    setBlockTransform(partial)
  }

  function snapValue(v: number): number {
    if (guidePrefs.snapEnabled && guidePrefs.snapToGrid && guidePrefs.gridStepPt > 0) {
      return snapToGridStep(v, guidePrefs.gridStepPt)
    }
    return v
  }

  if (target === 'effect' && effect) {
    const meta = EFFECT_META[effect.type] ?? { label: effect.type, description: '' }
    return (
      <aside className={shell}>
        <div className="border-b ui-border px-4 py-3">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] ui-muted">
            Ink Effect
          </h2>
          <p className="mt-1 text-sm font-medium">{meta.label}</p>
          <p className="text-xs ui-muted">{meta.description}</p>
        </div>
        <div className={contentClass.replace('space-y-4', 'space-y-3')}>
          <ControlSlider
            label="Intensity"
            value={effect.amount}
            min={0}
            max={1}
            step={0.01}
            display={`${Math.round(effect.amount * 100)}%`}
            onChange={(v) => updateEffect(effect.id, { amount: v })}
          />
          {multi && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="w-full"
              onClick={() => applyEffectsToSelection('replace')}
            >
              Apply effects to selected
            </Button>
          )}
        </div>
      </aside>
    )
  }

  if (!selected || target === 'paper' || target === 'page') {
    return (
      <aside className={shell}>
        <div className="border-b ui-border px-4 py-3">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] ui-muted">
            Page
          </h2>
          <p className="mt-1 text-xs ui-muted">Paper, size, and margins — no block selected</p>
        </div>
        <div className={contentClass.replace('space-y-4', 'space-y-3')}>
          <div className="space-y-1">
            <Label>Paper</Label>
            <Select value={doc.paperId} onValueChange={setPaperId}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PAPER_PRESETS.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <PageSizeControls />
          <ControlSlider
            label="Margin top"
            value={doc.layout.margins.top as number}
            min={0}
            max={120}
            step={1}
            defaultValue={48}
            display={`${doc.layout.margins.top} pt`}
            onChange={(v) =>
              setLayout({ margins: { ...doc.layout.margins, top: pt(v) } })
            }
          />
          <ControlSlider
            label="Margin bottom"
            value={doc.layout.margins.bottom as number}
            min={0}
            max={120}
            step={1}
            defaultValue={48}
            display={`${doc.layout.margins.bottom} pt`}
            onChange={(v) =>
              setLayout({ margins: { ...doc.layout.margins, bottom: pt(v) } })
            }
          />
        </div>
      </aside>
    )
  }

  const xMm = Number(ptToMm(pt(inkBounds.x + doc.blockTransform.xPt))).toFixed(1)
  const yMm = Number(ptToMm(pt(inkBounds.y + doc.blockTransform.yPt))).toFixed(1)
  const title =
    multi
      ? 'Multi-select'
      : blockType === 'signature'
        ? 'Signature'
        : blockType === 'date'
          ? 'Date'
          : blockType === 'writer'
            ? 'Writer'
            : 'Text'

  return (
    <aside className={shell}>
      <div className="border-b ui-border px-4 py-3">
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] ui-muted">
          {title}
        </h2>
        <p className="mt-1 text-sm">
          {multi
            ? `${selectedBlockIds.length} blocks selected`
            : `${blockType} · active`}
        </p>
      </div>
      <div className={contentClass}>
        {!multi && (
          <div className="flex items-center justify-between gap-2">
            <Label className="text-xs">Sync selected blocks</Label>
            <Switch checked={syncSelectedStyle} onCheckedChange={setSyncSelectedStyle} />
          </div>
        )}

        {templateBlocks.length > 0 && activeBlock && (
          <div className="space-y-2 rounded-md border ui-border ui-panel-card p-3">
            <div className="flex items-center justify-between gap-2">
              <Label className="text-[11px] ui-muted">Template</Label>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] ${
                  templateModified
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-emerald-100 text-emerald-800'
                }`}
              >
                {templateModified ? 'Modified' : 'Original'}
              </span>
            </div>
            {!multi && activeBlock.templateSlot && (
              <div className="truncate text-xs text-stone-500">{activeBlock.templateSlot}</div>
            )}
            <div className="grid grid-cols-3 gap-1">
              {(['position', 'style', 'all'] as const).map((mode) => (
                <Button
                  key={mode}
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-[10px] capitalize"
                  onClick={() => {
                    if (multi) resetSelectedBlocksToTemplateOrigin(mode)
                    else resetBlockToTemplateOrigin(activeBlock.id, mode)
                  }}
                >
                  {mode}
                </Button>
              ))}
            </div>
          </div>
        )}

        {multi && (
          <div className="space-y-2 rounded-md border ui-border ui-panel-card p-3">
            <Label className="text-[11px] ui-muted">Align & distribute</Label>
            <div className="grid grid-cols-3 gap-1">
              {(['left', 'center', 'right', 'top', 'middle', 'bottom'] as const).map((m) => (
                <Button
                  key={m}
                  type="button"
                  size="sm"
                  variant="outline"
                  className="capitalize"
                  onClick={() => alignSelected(m)}
                >
                  {m}
                </Button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-1">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => distributeSelected('horizontal')}
              >
                Distribute H
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => distributeSelected('vertical')}
              >
                Distribute V
              </Button>
            </div>
            <Label className="pt-1 text-[11px] ui-muted">Apply to selection</Label>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="w-full"
              onClick={() => applyStyleToSelection('selected')}
            >
              Style
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="w-full"
              onClick={() => applyMotionToSelection('selected', true)}
            >
              Motion
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="w-full"
              onClick={() => applyEffectsToSelection('replace', 'selected')}
            >
              Effects
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="w-full"
              onClick={() => applyEverythingToSelection('selected')}
            >
              Apply all
            </Button>
          </div>
        )}

        {!multi && (blockType === 'text' || blockType === 'writer') && (
          <div className="space-y-2">
            <Label className="text-[11px] ui-muted">Typography</Label>
            {activeBlock?.type === 'text' && (
              <div className="space-y-1">
                <Label className="text-[11px] ui-muted">Text role</Label>
                <Select
                  value={activeBlock.role ?? 'paragraph'}
                  onValueChange={(value) =>
                    setTextRole(value as import('@/lib/document').TextBlockRole)
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="paragraph">Paragraph</SelectItem>
                    <SelectItem value="quote">Quote</SelectItem>
                    <SelectItem value="poem">Poem</SelectItem>
                    <SelectItem value="verse">Verse</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
            <ControlSlider
              label="Font size"
              value={doc.layout.fontSize as number}
              min={10}
              max={48}
              step={1}
              defaultValue={18}
              display={`${doc.layout.fontSize} pt`}
              onChange={(v) => setLayout({ fontSize: pt(v) })}
            />
            <ControlSlider
              label="Letter"
              value={doc.layout.letterSpacing as number}
              min={-2}
              max={8}
              step={0.1}
              onChange={(v) => setLayout({ letterSpacing: pt(v) })}
            />
            <ControlSlider
              label="Line"
              value={doc.layout.lineSpacing}
              min={1}
              max={2.5}
              step={0.05}
              onChange={(v) => setLayout({ lineSpacing: v })}
            />
            <Label className="text-[11px] ui-muted">Pen shortcuts</Label>
            <div className="flex flex-wrap gap-1">
              {PEN_PRESETS.slice(0, 6).map((p) => (
                <Button
                  key={p.id}
                  type="button"
                  size="sm"
                  variant={doc.penId === p.id ? 'default' : 'outline'}
                  className="h-7 text-[10px]"
                  onClick={() => setPenId(p.id)}
                  title={getPenPreset(p.id).label}
                >
                  {p.label.split(' ')[0]}
                </Button>
              ))}
            </div>
            {blockType === 'writer' && activeBlock && (
              <div className="space-y-1">
                <Label className="text-[11px] ui-muted">Writer name</Label>
                <input
                  className="w-full rounded-md border border-stone-300 bg-white px-2 py-1.5 text-sm"
                  value={activeBlock.writer ?? ''}
                  onChange={(e) => setBlockWriter(activeBlock.id, e.target.value)}
                  placeholder="Writer"
                />
              </div>
            )}
          </div>
        )}

        {!multi && blockType === 'signature' && activeBlock?.type === 'signature' && (
          <div className="space-y-2 rounded-md border ui-border ui-panel-card p-3">
            <Label className="text-[11px] ui-muted">Signature source</Label>
            <p className="text-[11px] text-stone-500">
              {activeBlock.imageUrl
                ? 'Uploaded image is used first. Typed text is an optional fallback.'
                : !activeBlock.text.trim() || activeBlock.templateSlot === 'signature-image'
                  ? 'Upload a photo or SVG for this image signature slot.'
                  : 'Type a name for ink handwriting, or upload a photo or SVG.'}
            </p>
            <input
              ref={signatureImageRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml,.png,.jpg,.jpeg,.webp,.svg"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (!file) return
                try {
                  const { loadSignatureImageFile } = await import(
                    '@/lib/signature/loadSignatureImage'
                  )
                  const loaded = await loadSignatureImageFile(file)
                  updateSignatureBlock(activeBlock.id, loaded)
                } catch (err) {
                  console.error(err)
                  window.alert(
                    err instanceof Error ? err.message : 'Could not load signature image',
                  )
                }
              }}
            />
            <Button
              type="button"
              size="sm"
              variant={
                !activeBlock.imageUrl &&
                (!activeBlock.text.trim() || activeBlock.templateSlot === 'signature-image')
                  ? 'default'
                  : 'outline'
              }
              className="w-full"
              onClick={() => signatureImageRef.current?.click()}
            >
              {activeBlock.imageUrl ? 'Replace image' : 'Upload image'}
            </Button>
            {activeBlock.imageUrl && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="w-full"
                onClick={() =>
                  updateSignatureBlock(activeBlock.id, {
                    imageUrl: null,
                    imageMime: null,
                    imageNaturalWidth: null,
                    imageNaturalHeight: null,
                    imageWidthPt: null,
                  })
                }
              >
                Clear image
              </Button>
            )}
            {!activeBlock.imageUrl ? (
              <div className="space-y-1">
                <Label className="text-[11px] ui-muted">Typed name</Label>
                <input
                  className="w-full rounded-md border border-stone-300 bg-white px-2 py-1.5 text-sm"
                  value={activeBlock.text ?? ''}
                  onChange={(e) => updateSignatureBlock(activeBlock.id, { text: e.target.value })}
                  placeholder="Typed signature"
                />
              </div>
            ) : (
              <p className="text-[10px] text-stone-400">
                Clear the image to use a typed signature instead.
              </p>
            )}
          </div>
        )}

        {!multi && blockType === 'date' && activeBlock?.type === 'date' && (
          <div className="space-y-2 rounded-md border ui-border ui-panel-card p-3">
            <Label className="text-[11px] ui-muted">Date</Label>
            <Select
              value={activeBlock.format ?? 'DD MMMM YYYY'}
              onValueChange={(v) =>
                updateDateBlock(activeBlock.id, {
                  format: v as typeof activeBlock.format,
                })
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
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
                  activeBlock.dateSource === 'fixed' ? 'bg-stone-800 text-white' : 'bg-stone-100'
                }`}
                onClick={() => updateDateBlock(activeBlock.id, { dateSource: 'fixed' })}
              >
                Fixed
              </button>
              <button
                type="button"
                className={`rounded px-2 py-1 ${
                  activeBlock.dateSource === 'today' ? 'bg-stone-800 text-white' : 'bg-stone-100'
                }`}
                onClick={() => updateDateBlock(activeBlock.id, { dateSource: 'today' })}
              >
                Today
              </button>
            </div>
            {activeBlock.dateSource === 'fixed' && (
              <input
                type="date"
                className="w-full rounded-md border border-stone-300 bg-white px-2 py-1.5 text-sm"
                value={activeBlock.date ?? ''}
                onChange={(e) => updateDateBlock(activeBlock.id, { date: e.target.value })}
              />
            )}
          </div>
        )}

        <div className="flex gap-1">
          <Button type="button" size="sm" variant="outline" className="flex-1" onClick={copyStyle}>
            Copy Style
          </Button>
          <Button type="button" size="sm" variant="outline" className="flex-1" onClick={pasteStyle}>
            Paste Style
          </Button>
        </div>

        <div>
          <Label className="mb-2 block text-[11px] ui-muted">Position</Label>
          <div className="grid grid-cols-2 gap-3">
            <ControlSlider
              label="X"
              value={doc.blockTransform.xPt}
              min={-200}
              max={400}
              step={1}
              display={`${xMm} mm`}
              onChange={(v) => onTransformChange({ xPt: v })}
              onCommit={() => {
                const snapped = snapValue(doc.blockTransform.xPt)
                if (snapped !== doc.blockTransform.xPt) setBlockTransform({ xPt: snapped })
                commitBlockTransform()
              }}
            />
            <ControlSlider
              label="Y"
              value={doc.blockTransform.yPt}
              min={-200}
              max={400}
              step={1}
              display={`${yMm} mm`}
              onChange={(v) => onTransformChange({ yPt: v })}
              onCommit={() => {
                const snapped = snapValue(doc.blockTransform.yPt)
                if (snapped !== doc.blockTransform.yPt) setBlockTransform({ yPt: snapped })
                commitBlockTransform()
              }}
            />
          </div>
          {!multi && (blockType === 'signature' || blockType === 'date' || blockType === 'writer') && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="mt-1.5 w-full text-[11px] text-stone-500"
              onClick={() => {
                const role = blockType as PlacementRole
                const placement = placementForRole(role, {
                  pageSize: doc.pageSize,
                  orientation: doc.orientation,
                  customPage: doc.customPage,
                  margins: doc.layout.margins,
                })
                beginBlockTransform()
                setBlockTransform({
                  xPt: placement.xPt,
                  yPt: placement.yPt,
                  scale: placement.scale,
                  rotationDeg: placement.rotationDeg,
                })
                commitBlockTransform()
              }}
            >
              Reset to default position
            </Button>
          )}
        </div>
        <div>
          <Label className="mb-2 block text-[11px] ui-muted">Frame</Label>
          <div className="grid grid-cols-2 gap-3">
            <ControlSlider
              label="Width"
              value={doc.blockTransform.width ?? 200}
              min={100}
              max={800}
              step={1}
              display={`${Math.round(doc.blockTransform.width ?? 200)} pt`}
              onChange={(v) => onTransformChange({ width: v })}
              onCommit={() => commitBlockTransform()}
            />
            <ControlSlider
              label="Height"
              value={doc.blockTransform.height ?? 80}
              min={16}
              max={600}
              step={1}
              display={`${Math.round(doc.blockTransform.height ?? 80)} pt`}
              onChange={(v) => onTransformChange({ height: v })}
              onCommit={() => commitBlockTransform()}
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label className="mb-0 block text-[11px] ui-muted">Transform</Label>
          <ControlSlider
            label="Scale"
            value={doc.blockTransform.scale}
            min={0.25}
            max={4}
            step={0.01}
            defaultValue={1}
            display={`${Math.round(doc.blockTransform.scale * 100)}%`}
            onChange={(v) => onTransformChange({ scale: v })}
            onCommit={() => commitBlockTransform()}
          />
          <ControlSlider
            label="Angle"
            value={doc.blockTransform.rotationDeg}
            min={-180}
            max={180}
            step={0.5}
            defaultValue={0}
            display={`${doc.blockTransform.rotationDeg.toFixed(1)}°`}
            onChange={(v) => onTransformChange({ rotationDeg: v })}
            onCommit={() => commitBlockTransform()}
          />
        </div>
      </div>
    </aside>
  )
}
