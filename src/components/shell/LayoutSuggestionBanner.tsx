'use client'

import { useEditorStore } from '@/hooks/useEditorStore'
import { Button } from '@/components/ui/button'
import { WORKSPACE_LAYOUTS } from '@/lib/workspace/layout'

/** Non-forcing soft suggestion to switch workspace mode. */
export function LayoutSuggestionBanner() {
  const suggestion = useEditorStore((s) => s.layoutSuggestion)
  const setLayoutSuggestion = useEditorStore((s) => s.setLayoutSuggestion)
  const setWorkspaceLayout = useEditorStore((s) => s.setWorkspaceLayout)
  const setAutoSuggestLayouts = useEditorStore((s) => s.setAutoSuggestLayouts)
  const current = useEditorStore((s) => s.workspaceLayout)

  if (!suggestion || suggestion === current) return null
  const meta = WORKSPACE_LAYOUTS.find((m) => m.id === suggestion)

  return (
    <div className="pointer-events-none absolute inset-x-0 top-12 z-40 flex justify-center px-3">
      <div className="pointer-events-auto flex max-w-md flex-wrap items-center gap-2 rounded-lg border border-amber-200/80 bg-amber-50/95 px-3 py-2 text-xs text-amber-950 shadow-md backdrop-blur-sm">
        <span>
          Switch to <strong>{meta?.label ?? suggestion}</strong>
          {meta?.description ? ` — ${meta.description}` : ''}?
        </span>
        <Button
          type="button"
          size="sm"
          className="h-7"
          onClick={() => setWorkspaceLayout(suggestion)}
        >
          Switch
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-7"
          onClick={() => setLayoutSuggestion(null)}
        >
          Dismiss
        </Button>
        <button
          type="button"
          className="text-[10px] underline opacity-70"
          onClick={() => {
            setAutoSuggestLayouts(false)
            setLayoutSuggestion(null)
          }}
        >
          Don&apos;t suggest
        </button>
      </div>
    </div>
  )
}
