'use client'

import { useEditorStore } from '@/hooks/useEditorStore'
import { PEN_PRESETS } from '@/lib/pens/registry'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

export function PenSelector() {
  const penId = useEditorStore((s) => s.document.penId)
  const setPenId = useEditorStore((s) => s.setPenId)

  return (
    <div className="space-y-2">
      <Select value={penId} onValueChange={setPenId}>
        <SelectTrigger>
          <SelectValue placeholder="Select pen" />
        </SelectTrigger>
        <SelectContent>
          {PEN_PRESETS.map((p) => (
            <SelectItem key={p.id} value={p.id}>
              {p.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="text-[11px] leading-snug text-stone-500">
        Pencil, ballpoint, fountain, gel, marker, brush, calligraphy — tune ink effects in Realism.
      </p>
    </div>
  )
}
