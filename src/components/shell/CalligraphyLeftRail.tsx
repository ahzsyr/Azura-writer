'use client'

import { useEditorStore } from '@/hooks/useEditorStore'
import { FontSelector } from '@/components/FontSelector/FontSelector'
import { PenSelector } from '@/components/PenSelector/PenSelector'
import { ControlSlider } from '@/components/shell/ControlSlider'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { MOTION_PRESET_LABELS } from '@/lib/motion/presets'
import type { WritingMotionPreset } from '@/lib/document'
import {
  EFFECT_META,
  listAddableEffectTypes,
} from '@/lib/effects/docEffects'

/** Calligraphy mode left rail — Basic vs Advanced realism controls. */
export function CalligraphyLeftRail() {
  const advanced = useEditorStore((s) => s.calligraphyAdvanced)
  const setCalligraphyAdvanced = useEditorStore((s) => s.setCalligraphyAdvanced)
  const setTextRole = useEditorStore((s) => s.setTextRole)
  const doc = useEditorStore((s) => s.document)
  const setWritingMotion = useEditorStore((s) => s.setWritingMotion)
  const setWritingMotionPreset = useEditorStore((s) => s.setWritingMotionPreset)
  const applyPenEffects = useEditorStore((s) => s.applyPenEffects)
  const addEffect = useEditorStore((s) => s.addEffect)
  const updateEffect = useEditorStore((s) => s.updateEffect)
  const m = doc.writingMotion
  const active = doc.blocks.find((b) => b.id === doc.activeBlockId)

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Label className="text-[11px] ui-muted">Detail</Label>
        <div className="flex rounded-md border ui-border p-0.5">
          <button
            type="button"
            className={`rounded px-2 py-0.5 text-[10px] ${!advanced ? 'ui-accent-bg ui-accent-text' : 'ui-muted-fg'}`}
            onClick={() => setCalligraphyAdvanced(false)}
          >
            Basic
          </button>
          <button
            type="button"
            className={`rounded px-2 py-0.5 text-[10px] ${advanced ? 'ui-accent-bg ui-accent-text' : 'ui-muted-fg'}`}
            onClick={() => setCalligraphyAdvanced(true)}
          >
            Advanced
          </button>
        </div>
      </div>

      <div className="space-y-1">
        <Label className="text-[11px] ui-muted">Font</Label>
        <FontSelector />
      </div>

      {active?.type === 'text' && (
        <div className="space-y-1">
          <Label className="text-[11px] ui-muted">Text role</Label>
          <Select
            value={active.role ?? 'paragraph'}
            onValueChange={(v) => setTextRole(v as 'paragraph' | 'quote' | 'poem' | 'verse')}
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

      <div className="space-y-1">
        <Label className="text-[11px] ui-muted">Pen</Label>
        <PenSelector />
      </div>

      <div className="space-y-1">
        <Label className="text-[11px] ui-muted">Motion preset</Label>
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

      <div className="flex items-center justify-between gap-2">
        <Label className="text-[11px]">Writing motion</Label>
        <Switch
          checked={m.enabled}
          onCheckedChange={(v) => setWritingMotion({ enabled: v })}
        />
      </div>

      {advanced && (
        <div className="space-y-3 border-t ui-border pt-3">
          <ControlSlider
            label="Amount"
            value={m.amount}
            min={0}
            max={1}
            step={0.01}
            display={`${Math.round(m.amount * 100)}%`}
            onChange={(v) => setWritingMotion({ amount: v })}
          />
          <ControlSlider
            label="Baseline drift"
            value={m.baselineDrift}
            min={0}
            max={1}
            step={0.01}
            display={`${Math.round(m.baselineDrift * 100)}%`}
            onChange={(v) => setWritingMotion({ baselineDrift: v })}
          />
          <ControlSlider
            label="Pressure variation"
            value={m.pressureVariation}
            min={0}
            max={1}
            step={0.01}
            display={`${Math.round(m.pressureVariation * 100)}%`}
            onChange={(v) => setWritingMotion({ pressureVariation: v })}
          />
          <Button type="button" size="sm" variant="outline" className="w-full" onClick={() => applyPenEffects()}>
            Apply pen effects
          </Button>
          <Select onValueChange={(type) => addEffect(type)}>
            <SelectTrigger>
              <SelectValue placeholder="+ Add effect" />
            </SelectTrigger>
            <SelectContent>
              {listAddableEffectTypes().map((type) => (
                <SelectItem key={type} value={type}>
                  {EFFECT_META[type]?.label ?? type}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {doc.effects.map((fx) => (
            <ControlSlider
              key={fx.id}
              label={EFFECT_META[fx.type]?.label ?? fx.type}
              value={fx.amount}
              min={0}
              max={1}
              step={0.01}
              display={`${Math.round(fx.amount * 100)}%`}
              onChange={(v) => updateEffect(fx.id, { amount: v })}
            />
          ))}
        </div>
      )}
    </div>
  )
}
