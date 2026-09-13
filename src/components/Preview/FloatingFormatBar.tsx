'use client'

import { useEffect, useMemo, useState } from 'react'
import { useEditorStore } from '@/hooks/useEditorStore'
import { getBuiltinFonts, refreshBuiltinFontsFromServer, type FontAsset } from '@/lib/fonts/FontLoader'
import { color, pt } from '@/lib/units'
import { normalizeArabicMarks } from '@/lib/document'
import type { WriterBlock } from '@/lib/document'
import { ControlSlider } from '@/components/shell/ControlSlider'

type Bounds = { x: number; y: number; width: number; height: number }
type Mixed<T> = T | 'mixed'

const MIXED = '__mixed__'
const LINE_HEIGHTS = [1, 1.15, 1.5, 2] as const

function isTextLike(block: WriterBlock): boolean {
  return block.type === 'text' || block.type === 'writer' || block.type === 'date'
}

function sameOrMixed<T>(values: T[]): Mixed<T> | undefined {
  if (!values.length) return undefined
  const first = values[0]
  return values.every((value) => Object.is(value, first)) ? first : 'mixed'
}

function cssColor(value: Mixed<string> | undefined, fallback: string): string {
  return typeof value === 'string' && value !== 'mixed' ? value : fallback
}

function visualBox(block: WriterBlock, bounds: Bounds): Bounds {
  return {
    x: bounds.x + block.blockTransform.xPt,
    y: bounds.y + block.blockTransform.yPt,
    width: bounds.width * block.blockTransform.scale,
    height: bounds.height * block.blockTransform.scale,
  }
}

export function FloatingFormatBar() {
  const doc = useEditorStore((s) => s.document)
  const selected = useEditorStore((s) => s.selectedBlock)
  const selectedBlockIds = useEditorStore((s) => s.selectedBlockIds)
  const editingBlockId = useEditorStore((s) => s.editingBlockId)
  const blockBoundsMap = useEditorStore((s) => s.blockBoundsMap)
  const inkLayers = useEditorStore((s) => s.inkLayers)
  const setFontId = useEditorStore((s) => s.setFontId)
  const setLayout = useEditorStore((s) => s.setLayout)
  const setTextRole = useEditorStore((s) => s.setTextRole)
  const duplicateSelected = useEditorStore((s) => s.duplicateSelected)
  const deleteSelected = useEditorStore((s) => s.deleteSelected)
  const customFonts = useEditorStore((s) => s.document.customFonts)
  const [fonts, setFonts] = useState<FontAsset[]>(() => getBuiltinFonts())

  useEffect(() => {
    let cancelled = false
    void refreshBuiltinFontsFromServer().then((list) => {
      if (!cancelled) setFonts(list)
    })
    return () => {
      cancelled = true
    }
  }, [])

  const selection = useMemo(() => {
    if (!selected || editingBlockId) return null
    const ids = selectedBlockIds.length ? selectedBlockIds : [doc.activeBlockId]
    const blocks = ids
      .map((id) => doc.blocks.find((block) => block.id === id))
      .filter((block): block is WriterBlock => Boolean(block))
      .filter(isTextLike)
    if (!blocks.length || blocks.length !== ids.length) return null

    const boxes = blocks
      .map((block) => {
        const bounds = inkLayers.find((layer) => layer.blockId === block.id)?.bounds ?? blockBoundsMap[block.id]
        return bounds ? visualBox(block, bounds) : null
      })
      .filter((box): box is Bounds => Boolean(box))
    if (!boxes.length) return null

    const left = Math.min(...boxes.map((box) => box.x))
    const top = Math.min(...boxes.map((box) => box.y))
    const right = Math.max(...boxes.map((box) => box.x + box.width))
    const active = blocks.find((block) => block.id === doc.activeBlockId) ?? blocks[0]!
    const styles = blocks.map((block) => block.style)

    return {
      active,
      count: blocks.length,
      x: (left + right) / 2,
      y: Math.max(8, top - 54),
      fontId: sameOrMixed(styles.map((style) => style.fontId)),
      fontSize: sameOrMixed(styles.map((style) => Number(style.fontSize))),
      inkColor: sameOrMixed(styles.map((style) => style.inkColor as string)),
      harakatColor: sameOrMixed(styles.map((style) => normalizeArabicMarks(style.arabicMarks).color as string)),
      alignment: sameOrMixed(styles.map((style) => style.alignment)),
      lineSpacing: sameOrMixed(styles.map((style) => style.lineSpacing)),
      letterSpacing: sameOrMixed(styles.map((style) => Number(style.letterSpacing))),
      role: sameOrMixed(blocks.map((block) => (block.type === 'text' ? (block.role ?? 'paragraph') : 'paragraph'))),
    }
  }, [blockBoundsMap, doc.activeBlockId, doc.blocks, editingBlockId, inkLayers, selected, selectedBlockIds])

  if (!selection) return null

  const setHarakatColor = (nextColor: string) => {
    const marks = normalizeArabicMarks(selection.active.style.arabicMarks)
    setLayout({
      arabicMarks: normalizeArabicMarks({
        ...marks,
        enabled: true,
        color: color(nextColor),
      }),
    })
  }

  return (
    <div
      className="pointer-events-auto absolute z-30 flex -translate-x-1/2 items-center gap-1 rounded-lg border border-stone-300 bg-[#f7f3ea] px-2 py-1.5 text-[11px] text-stone-700 shadow-md"
      style={{ left: selection.x, top: selection.y }}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      role="toolbar"
      aria-label="Floating format bar"
    >
      {selection.count > 1 && <span className="px-1 text-stone-500">Mixed</span>}
      {selection.active.type === 'text' && (
        <select
          className="h-7 rounded border border-stone-300 bg-white px-1"
          value={selection.role === 'mixed' ? MIXED : selection.role}
          onChange={(e) => {
            if (e.target.value !== MIXED) {
              setTextRole(e.target.value as import('@/lib/document').TextBlockRole)
            }
          }}
          aria-label="Text role"
        >
          {selection.role === 'mixed' && <option value={MIXED}>Mixed role</option>}
          <option value="paragraph">Paragraph</option>
          <option value="quote">Quote</option>
          <option value="poem">Poem</option>
          <option value="verse">Verse</option>
        </select>
      )}
      <select
        className="h-7 max-w-[150px] rounded border border-stone-300 bg-white px-1"
        value={selection.fontId === 'mixed' ? MIXED : selection.fontId}
        onChange={(e) => {
          if (e.target.value !== MIXED) setFontId(e.target.value)
        }}
        aria-label="Font family"
      >
        {selection.fontId === 'mixed' && <option value={MIXED}>Mixed</option>}
        {fonts.map((font) => (
          <option key={font.id} value={font.id}>
            {font.label}
          </option>
        ))}
        {customFonts.map((font) => (
          <option key={font.id} value={font.id}>
            {font.name} (custom)
          </option>
        ))}
      </select>
      <ControlSlider
        compact
        label="Size"
        value={selection.fontSize === 'mixed' ? 18 : selection.fontSize ?? 18}
        min={6}
        max={96}
        step={1}
        onChange={(v) => setLayout({ fontSize: pt(v) })}
      />
      <input
        type="color"
        value={cssColor(selection.inkColor, '#1c1917')}
        onChange={(e) => setLayout({ inkColor: color(e.target.value) })}
        className="h-7 w-7 cursor-pointer rounded border border-stone-300"
        title={selection.inkColor === 'mixed' ? 'Ink color: Mixed' : 'Ink color'}
      />
      <input
        type="color"
        value={cssColor(selection.harakatColor, '#1c1917')}
        onChange={(e) => setHarakatColor(e.target.value)}
        className="h-7 w-7 cursor-pointer rounded border border-stone-300"
        title={selection.harakatColor === 'mixed' ? 'Harakat color: Mixed' : 'Harakat color'}
      />
      <div className="flex overflow-hidden rounded border border-stone-300 bg-white">
        {(['start', 'center', 'end'] as const).map((alignment) => (
          <button
            key={alignment}
            type="button"
            className={`h-7 px-2 ${selection.alignment === alignment ? 'bg-stone-800 text-white' : 'hover:bg-stone-100'}`}
            onClick={() => setLayout({ alignment })}
            title={`Align ${alignment}`}
          >
            {alignment === 'start' ? 'Start' : alignment === 'center' ? 'Center' : 'End'}
          </button>
        ))}
      </div>
      <select
        className="h-7 rounded border border-stone-300 bg-white px-1"
        value={selection.lineSpacing === 'mixed' ? MIXED : String(selection.lineSpacing)}
        onChange={(e) => {
          if (e.target.value !== MIXED) setLayout({ lineSpacing: Number(e.target.value) })
        }}
        aria-label="Line height"
      >
        {selection.lineSpacing === 'mixed' && <option value={MIXED}>Mixed</option>}
        {LINE_HEIGHTS.map((height) => (
          <option key={height} value={height}>
            {height}
          </option>
        ))}
      </select>
      <ControlSlider
        compact
        label="Track"
        value={selection.letterSpacing === 'mixed' ? 0 : selection.letterSpacing ?? 0}
        min={-5}
        max={20}
        step={0.1}
        onChange={(v) => setLayout({ letterSpacing: pt(v) })}
      />
      <span className="mx-0.5 h-5 w-px bg-stone-300" aria-hidden />
      <button
        type="button"
        className="h-7 rounded px-2 hover:bg-stone-200"
        onClick={() => duplicateSelected()}
      >
        Duplicate
      </button>
      <button
        type="button"
        className="h-7 rounded px-2 hover:bg-stone-200"
        onClick={() => deleteSelected()}
      >
        Delete
      </button>
    </div>
  )
}
