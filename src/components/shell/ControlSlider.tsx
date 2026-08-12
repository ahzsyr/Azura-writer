'use client'

import { useEditorStore } from '@/hooks/useEditorStore'
import { Label } from '@/components/ui/label'
import { Slider } from '@/components/ui/slider'

export function ControlSlider({
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
  onCommit,
}: {
  label: string
  value: number
  min: number
  max: number
  step: number
  display?: string
  onChange: (v: number) => void
  /** Fired when the user finishes a slider gesture (pointer up). */
  onCommit?: (v: number) => void
}) {
  const safe = Number.isFinite(value) ? value : min
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <Label className="text-[11px] text-stone-600">{label}</Label>
        <span className="text-[11px] tabular-nums text-stone-500">
          {display ?? safe.toFixed(step < 1 ? 2 : 0)}
        </span>
      </div>
      <Slider
        value={[safe]}
        min={min}
        max={max}
        step={step}
        onValueChange={(v) => onChange(v[0] ?? safe)}
        onValueCommit={(v) => onCommit?.(v[0] ?? safe)}
      />
    </div>
  )
}

export function useLayoutControls() {
  const layout = useEditorStore((s) => s.document.layout)
  const setLayout = useEditorStore((s) => s.setLayout)
  return { layout, setLayout }
}
