'use client'

import { useMemo, useState } from 'react'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useEditorStore } from '@/hooks/useEditorStore'
import {
  getPagePreset,
  listPresetsByCategory,
  resolvePagePt,
  toPageUnits,
  type PagePresetCategory,
  type PageSizeName,
} from '@/lib/units'

function formatDims(pageSize: string, orientation: 'portrait' | 'landscape', customPage?: { widthPt: number; heightPt: number }) {
  const preset = getPagePreset(pageSize)
  const { widthPt, heightPt } = resolvePagePt({ pageSize, orientation, customPage })
  if (preset?.unit === 'px' || pageSize === 'Custom') {
    return `${Math.round(widthPt as number)} × ${Math.round(heightPt as number)} px`
  }
  // paper: show mm from preset label sizes when available
  if (preset?.unit === 'mm') {
    return `${preset.width} × ${preset.height} mm`
  }
  return `${Math.round(widthPt as number)} × ${Math.round(heightPt as number)} pt`
}

export function PageSizeControls() {
  const doc = useEditorStore((s) => s.document)
  const setPage = useEditorStore((s) => s.setPage)
  const setCustomPage = useEditorStore((s) => s.setCustomPage)

  const currentPreset = getPagePreset(doc.pageSize)
  const category: PagePresetCategory =
    currentPreset?.category ?? (doc.pageSize === 'Custom' ? 'custom' : 'paper')

  const [customUnit, setCustomUnit] = useState<'px' | 'mm' | 'pt'>('px')
  const [customW, setCustomW] = useState(1080)
  const [customH, setCustomH] = useState(1080)

  const formats = useMemo(() => listPresetsByCategory(category), [category])
  const locked = currentPreset?.lockOrientation === true
  const dimsLabel = formatDims(doc.pageSize, doc.orientation, doc.customPage)

  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <Label>Preset</Label>
        <Select
          value={category}
          onValueChange={(v) => {
            const cat = v as PagePresetCategory
            const first = listPresetsByCategory(cat)[0]
            if (first) {
              setPage(first.id as PageSizeName, doc.orientation)
            }
          }}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="paper">Physical Paper</SelectItem>
            <SelectItem value="social">Social Media</SelectItem>
            <SelectItem value="custom">Custom</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {category !== 'custom' && (
        <div className="space-y-1">
          <Label>Format</Label>
          <Select
            value={doc.pageSize}
            onValueChange={(v) => setPage(v as PageSizeName, doc.orientation)}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {formats.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {category === 'custom' && (
        <div className="space-y-2">
          <div className="space-y-1">
            <Label>Unit</Label>
            <Select
              value={customUnit}
              onValueChange={(v) => setCustomUnit(v as 'px' | 'mm' | 'pt')}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="px">px</SelectItem>
                <SelectItem value="mm">mm</SelectItem>
                <SelectItem value="pt">pt</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label>Width</Label>
              <input
                type="number"
                min={1}
                value={customW}
                onChange={(e) => setCustomW(Number(e.target.value) || 1)}
                className="h-9 w-full rounded border border-stone-300 px-2 text-sm"
              />
            </div>
            <div className="space-y-1">
              <Label>Height</Label>
              <input
                type="number"
                min={1}
                value={customH}
                onChange={(e) => setCustomH(Number(e.target.value) || 1)}
                className="h-9 w-full rounded border border-stone-300 px-2 text-sm"
              />
            </div>
          </div>
          <button
            type="button"
            className="w-full rounded border border-stone-300 bg-white px-2 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
            onClick={() => {
              const widthPt = toPageUnits(customW, customUnit, 72) as number
              const heightPt = toPageUnits(customH, customUnit, 72) as number
              setCustomPage({ widthPt, heightPt })
            }}
          >
            Apply custom size
          </button>
        </div>
      )}

      <p className="text-[11px] text-stone-500">{dimsLabel}</p>

      {!locked && (
        <div className="space-y-1">
          <Label>Orientation</Label>
          <Select
            value={doc.orientation}
            onValueChange={(v) => setPage(doc.pageSize, v as 'portrait' | 'landscape')}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="portrait">Portrait</SelectItem>
              <SelectItem value="landscape">Landscape</SelectItem>
            </SelectContent>
          </Select>
        </div>
      )}
    </div>
  )
}
