'use client'

import { useEffect, useState } from 'react'
import { useEditorStore } from '@/hooks/useEditorStore'
import { getAssistantProvider, type AssistantSuggestion } from '@/lib/assistant'
import { Button } from '@/components/ui/button'
import { color, opacity, pt } from '@/lib/units'

export function AssistantPanel() {
  const document = useEditorStore((s) => s.document)
  const applyPartial = useEditorStore((s) => s.applyPartial)
  const setLayout = useEditorStore((s) => s.setLayout)
  const [suggestions, setSuggestions] = useState<AssistantSuggestion[]>([])

  useEffect(() => {
    const t = setTimeout(async () => {
      const provider = getAssistantProvider()
      const result = await provider.suggest({ document })
      setSuggestions(result.suggestions)
    }, 200)
    return () => clearTimeout(t)
  }, [document])

  return (
    <div className="space-y-2">
      <div className="space-y-2">
        {suggestions.map((s, i) => (
          <div key={i} className="rounded-md border border-stone-200 bg-stone-50 p-2">
            <div className="text-sm font-medium text-stone-800">{s.title}</div>
            <div className="mb-2 text-xs text-stone-500">{s.reason}</div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                if (s.apply.fontId) applyPartial({ fontId: s.apply.fontId })
                if (s.apply.penId) applyPartial({ penId: s.apply.penId })
                if (s.apply.paperId) applyPartial({ paperId: s.apply.paperId })
                if (s.apply.layout) {
                  const layout = { ...s.apply.layout }
                  if (typeof layout.fontSize === 'number') layout.fontSize = pt(layout.fontSize as number)
                  if (typeof layout.opacity === 'number') layout.opacity = opacity(layout.opacity as number)
                  if (typeof layout.inkColor === 'string') layout.inkColor = color(layout.inkColor as string)
                  setLayout(layout)
                }
              }}
            >
              Apply
            </Button>
          </div>
        ))}
        {!suggestions.length && (
          <p className="text-xs text-stone-500">Local heuristics will appear as you write.</p>
        )}
      </div>
    </div>
  )
}
