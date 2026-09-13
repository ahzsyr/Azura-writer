'use client'

import { WORKSPACE_LAYOUTS, type WorkspaceLayoutId } from '@/lib/workspace/layout'
import { useEditorStore } from '@/hooks/useEditorStore'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

export function WorkspaceSwitcher({ compact = false }: { compact?: boolean }) {
  const layout = useEditorStore((s) => s.workspaceLayout)
  const setWorkspaceLayout = useEditorStore((s) => s.setWorkspaceLayout)

  return (
    <div className={compact ? 'min-w-[7.5rem]' : 'min-w-[9rem]'}>
      {!compact && (
        <span className="mb-0.5 block text-[10px] uppercase tracking-wider ui-muted">Layout</span>
      )}
      <Select
        value={layout}
        onValueChange={(v) => setWorkspaceLayout(v as WorkspaceLayoutId)}
      >
        <SelectTrigger className={compact ? 'h-8 text-xs' : 'h-9 text-sm'} aria-label="Workspace layout">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {WORKSPACE_LAYOUTS.map((m) => (
            <SelectItem key={m.id} value={m.id} title={m.description}>
              {m.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
