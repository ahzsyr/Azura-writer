'use client'

import { useEditorStore } from '@/hooks/useEditorStore'
import { NAV_GROUPS } from '@/components/shell/navGroups'
import { cn } from '@/lib/utils'

interface Props {
  /** Called when a section item is clicked (for mobile drawer open) */
  onSelect?: () => void
}

export function SectionNav({ onSelect }: Props) {
  const active = useEditorStore((s) => s.activeSection)
  const setActive = useEditorStore((s) => s.setActiveSection)
  const setZoom = useEditorStore((s) => s.setZoom)

  return (
    <div className="flex shrink-0 flex-col border-b ui-border ui-chrome-deep">
      {/* Section groups row */}
      <div className="flex items-stretch overflow-x-auto">
        {NAV_GROUPS.map((group, gi) => (
          <div
            key={group.label}
            className={cn(
              'flex shrink-0 flex-col',
              gi > 0 && 'border-l ui-border',
            )}
          >
            <span className="px-2 pt-1 text-[8px] font-semibold uppercase tracking-[0.14em] ui-muted">
              {group.label}
            </span>
            <div className="flex flex-1 items-center gap-0.5 px-1.5 pb-1">
              {group.items.map((item) => {
                const Icon = item.icon
                const on = active === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActive(item.id)
                      onSelect?.()
                    }}
                    className={cn(
                      'flex items-center gap-1 rounded-md px-2 py-1 text-[11px] transition-colors whitespace-nowrap',
                      on ? 'ui-accent' : 'ui-muted-fg hover:bg-[var(--panel-muted)]',
                    )}
                    aria-label={item.label}
                    aria-current={on ? 'page' : undefined}
                    title={item.label}
                  >
                    <Icon className="h-3 w-3 shrink-0" />
                    {item.label}
                  </button>
                )
              })}
            </div>
          </div>
        ))}

        <div className="ml-auto flex shrink-0 items-center border-l ui-border px-2">
          <button
            type="button"
            onClick={() => setZoom(1)}
            className="shrink-0 text-[10px] ui-muted hover:text-[var(--foreground)]"
            title="Reset zoom"
          >
            Reset zoom
          </button>
        </div>
      </div>
    </div>
  )
}
