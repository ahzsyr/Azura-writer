'use client'

import { useEditorStore } from '@/hooks/useEditorStore'
import { Label, Separator } from '@/components/ui/label'
import { ControlSlider } from '@/components/shell/ControlSlider'
import { getPenPreset } from '@/lib/pens/registry'
import { color, opacity, pt } from '@/lib/units'
import { PageSizeControls } from '@/components/shell/PageSizeControls'

export function Controls() {
  const layout = useEditorStore((s) => s.document.layout)
  const block = useEditorStore((s) => s.document.blockTransform)
  const penId = useEditorStore((s) => s.document.penId)
  const overrides = useEditorStore((s) => s.document.penParamOverrides)
  const setLayout = useEditorStore((s) => s.setLayout)
  const setBlockTransform = useEditorStore((s) => s.setBlockTransform)
  const setPenOverride = useEditorStore((s) => s.setPenOverride)
  const pen = getPenPreset(penId)

  return (
    <div className="space-y-4 overflow-y-auto pr-1">
      <div>
        <Label>Page</Label>
        <div className="mt-2">
          <PageSizeControls />
        </div>
      </div>

      <Separator />
      <ControlSlider
        label="Font size"
        value={layout.fontSize as number}
        min={10}
        max={48}
        step={1}
        onChange={(v) => setLayout({ fontSize: pt(v) })}
      />
      <ControlSlider
        label="Letter spacing"
        value={layout.letterSpacing as number}
        min={-2}
        max={8}
        step={0.1}
        onChange={(v) => setLayout({ letterSpacing: pt(v) })}
      />
      <ControlSlider
        label="Line spacing"
        value={layout.lineSpacing}
        min={1}
        max={2.5}
        step={0.05}
        onChange={(v) => setLayout({ lineSpacing: v })}
      />
      <ControlSlider
        label="Margins"
        value={layout.margins.top as number}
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
        label="Writing angle"
        value={block.rotationDeg}
        min={-45}
        max={45}
        step={0.5}
        onChange={(v) => setBlockTransform({ rotationDeg: v })}
      />
      <ControlSlider
        label="Opacity"
        value={layout.opacity as number}
        min={0.3}
        max={1}
        step={0.01}
        onChange={(v) => setLayout({ opacity: opacity(v) })}
      />
      <ControlSlider
        label="Randomness"
        value={layout.randomness}
        min={0}
        max={1}
        step={0.01}
        onChange={(v) => setLayout({ randomness: v })}
      />
      <ControlSlider
        label="Pen pressure"
        value={layout.penPressure}
        min={0}
        max={1}
        step={0.01}
        onChange={(v) => setLayout({ penPressure: v })}
      />
      <ControlSlider
        label="Seed"
        value={layout.seed}
        min={1}
        max={9999}
        step={1}
        onChange={(v) => setLayout({ seed: Math.round(v) })}
      />

      <div className="space-y-1">
        <Label>Ink color</Label>
        <input
          type="color"
          value={layout.inkColor as string}
          onChange={(e) => setLayout({ inkColor: color(e.target.value) })}
          className="h-9 w-full cursor-pointer rounded border border-stone-300"
        />
      </div>

      <Separator />
      <Label>Pen effects ({pen.label})</Label>
      {pen.effects.map((fx) => (
        <ControlSlider
          key={fx.type}
          label={fx.type}
          value={overrides[fx.type] ?? fx.amount}
          min={0}
          max={1}
          step={0.01}
          onChange={(v) => setPenOverride(fx.type, v)}
        />
      ))}
    </div>
  )
}
