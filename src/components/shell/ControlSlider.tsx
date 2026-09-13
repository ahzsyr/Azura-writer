'use client'

import { useEffect, useRef, useState } from 'react'
import { useEditorStore } from '@/hooks/useEditorStore'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

const numberInputClass =
  'h-7 min-w-0 w-full rounded border border-stone-300 bg-white px-2 pr-1 text-right text-[11px] tabular-nums'

/** Numeric control — label/unit above, input below (fits narrow / 2-col grids). */
export function ControlSlider({
  label,
  value,
  min,
  max,
  step,
  display,
  compact = false,
  defaultValue,
  onChange,
  onCommit,
}: {
  label: string
  value: number
  min: number
  max: number
  step: number
  display?: string
  /** @deprecated Sliders removed; prop ignored. */
  showSlider?: boolean
  /** Dense single-row layout for toolbars (format bar, etc.). */
  compact?: boolean
  /** When set, shows a reset control that restores this value. */
  defaultValue?: number
  onChange: (v: number) => void
  /** Fired when the user commits a typed value (blur / Enter). */
  onCommit?: (v: number) => void
}) {
  const safe = Number.isFinite(value) ? value : min
  const [draft, setDraft] = useState(String(safe))
  const [editing, setEditing] = useState(false)
  const skipBlurCommitRef = useRef(false)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const nudgeRef = useRef<(multiplier: number) => void>(() => {})

  useEffect(() => {
    if (!editing) setDraft(String(safe))
  }, [editing, safe])

  function clamp(v: number): number {
    return Math.min(max, Math.max(min, v))
  }

  function commitDraft() {
    const parsed = Number(draft)
    if (!Number.isFinite(parsed)) {
      setDraft(String(safe))
      setEditing(false)
      return
    }
    const next = clamp(parsed)
    setDraft(String(next))
    setEditing(false)
    onChange(next)
    onCommit?.(next)
  }

  function nudge(multiplier: number) {
    const base = Number.isFinite(Number(draft)) ? Number(draft) : safe
    const next = clamp(base + step * multiplier)
    setDraft(String(next))
    setEditing(true)
    onChange(next)
    onCommit?.(next)
  }

  nudgeRef.current = nudge

  // Native wheel listeners are often passive; attach non-passive so preventDefault works.
  useEffect(() => {
    const el = inputRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      e.stopPropagation()
      if (e.deltaY === 0) return
      const dir = e.deltaY < 0 ? 1 : -1
      nudgeRef.current(e.shiftKey ? dir * 10 : dir)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  function resetDefault() {
    if (defaultValue == null || !Number.isFinite(defaultValue)) return
    const next = clamp(defaultValue)
    setDraft(String(next))
    onChange(next)
    onCommit?.(next)
  }

  const numberInput = (
    <input
      ref={inputRef}
      type="number"
      className={cn(
        numberInputClass,
        compact && 'h-7 w-14 shrink-0 px-1',
      )}
      value={draft}
      min={min}
      max={max}
      step={step}
      onFocus={() => setEditing(true)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (skipBlurCommitRef.current) {
          skipBlurCommitRef.current = false
          return
        }
        if (editing) commitDraft()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          skipBlurCommitRef.current = true
          commitDraft()
          e.currentTarget.blur()
        } else if (e.key === 'Escape') {
          skipBlurCommitRef.current = true
          setDraft(String(safe))
          setEditing(false)
          e.currentTarget.blur()
        } else if (e.key === 'ArrowUp') {
          e.preventDefault()
          nudge(e.shiftKey ? 10 : 1)
        } else if (e.key === 'ArrowDown') {
          e.preventDefault()
          nudge(e.shiftKey ? -10 : -1)
        }
      }}
      aria-label={`${label} value`}
    />
  )

  const resetBtn =
    defaultValue != null && Number.isFinite(defaultValue) && Math.abs(safe - defaultValue) > step / 2 ? (
      <button
        type="button"
        className="shrink-0 text-[10px] text-stone-400 underline hover:text-stone-600"
        onClick={resetDefault}
        title={`Reset to ${defaultValue}`}
      >
        Reset
      </button>
    ) : null

  if (compact) {
    return (
      <div className="flex items-center gap-1">
        <span className="text-[10px] text-stone-500">{label}</span>
        {numberInput}
        {resetBtn}
      </div>
    )
  }

  return (
    <div className="min-w-0 space-y-1">
      <div className="flex items-baseline justify-between gap-1.5">
        <Label className="truncate text-[11px] font-medium text-stone-600">{label}</Label>
        {display ? (
          <span className="shrink-0 text-[10px] tabular-nums text-stone-400">{display}</span>
        ) : null}
      </div>
      <div className="flex items-center gap-1.5">
        {numberInput}
        {resetBtn}
      </div>
    </div>
  )
}

export function useLayoutControls() {
  const layout = useEditorStore((s) => s.document.layout)
  const setLayout = useEditorStore((s) => s.setLayout)
  return { layout, setLayout }
}
