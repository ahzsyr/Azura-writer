'use client'

import { useEffect, useState } from 'react'
import type { DiagnosticsSnapshot } from '@/lib/diagnostics/DiagnosticsService'
import { PERFORMANCE_BUDGETS_MS } from '@/lib/diagnostics/DiagnosticsService'
import { Label } from '@/components/ui/label'

export function DiagnosticsPanel({
  getSnapshot,
}: {
  getSnapshot: () => DiagnosticsSnapshot
}) {
  const [snap, setSnap] = useState<DiagnosticsSnapshot | null>(null)

  useEffect(() => {
    const id = setInterval(() => setSnap(getSnapshot()), 500)
    return () => clearInterval(id)
  }, [getSnapshot])

  if (process.env.NODE_ENV === 'production') return null
  if (!snap) return null

  return (
    <div className="mt-4 rounded-md border border-dashed border-stone-300 bg-stone-50 p-3 text-xs">
      <Label>Diagnostics</Label>
      <div className="mt-2 space-y-1 text-stone-600">
        <div>Glyphs: {snap.glyphCount}</div>
        <div>Nodes: {snap.nodeCount}</div>
        <div>Memory est: {(snap.memoryEstimateBytes / 1024).toFixed(1)} KB</div>
        <div>Last export: {snap.lastExportBytes} B</div>
        {snap.timings.map((t) => (
          <div key={t.stage} className={t.overBudget ? 'text-amber-700' : ''}>
            {t.stage}: {t.ms.toFixed(1)}ms / {PERFORMANCE_BUDGETS_MS[t.stage]}ms
          </div>
        ))}
        {snap.warnings.map((w) => (
          <div key={w} className="text-amber-700">
            {w}
          </div>
        ))}
      </div>
    </div>
  )
}
