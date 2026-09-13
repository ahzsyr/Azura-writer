'use client'

import { cn } from '@/lib/utils'
import { useEditorStore } from '@/hooks/useEditorStore'
import { NAV_GROUPS } from '@/components/shell/navGroups'
import { orderedNavGroups } from '@/lib/workspace/layoutConfig'
import type { NavSection } from '@/hooks/slices/types'

/** Vertical icon rail — mobile tool drawer / Present peek */
export function LeftNav({
  className,
  sectionOrder,
}: {
  className?: string
  sectionOrder?: NavSection[]
}) {
  const active = useEditorStore((s) => s.activeSection)
  const setActive = useEditorStore((s) => s.setActiveSection)
  const groups = sectionOrder?.length ? orderedNavGroups(sectionOrder) : NAV_GROUPS

  return (
    <nav
      className={cn(
        'flex w-[64px] sm:w-[72px] shrink-0 flex-col gap-2 sm:gap-3 overflow-y-auto border-r ui-border ui-chrome-deep py-2 sm:py-3',
        className,
      )}
    >
      {groups.map((group) => (
        <div key={group.label} className="px-1 sm:px-1.5">
          <div className="mb-1 px-1 text-[8px] sm:text-[9px] font-semibold uppercase tracking-[0.12em] ui-muted">
            {group.label}
          </div>
          <div className="flex flex-col gap-0.5">
            {group.items.map((item) => {
              const Icon = item.icon
              const on = active === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActive(item.id)}
                  className={cn(
                    'flex flex-col items-center gap-0.5 rounded-lg px-0.5 sm:px-1 py-1.5 sm:py-2 text-[9px] sm:text-[10px] transition-colors',
                    on ? 'ui-accent' : 'ui-muted-fg hover:bg-[var(--panel-muted)]',
                  )}
                  aria-label={item.label}
                  aria-current={on ? 'page' : undefined}
                  title={item.label}
                >
                  <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                  <span className="leading-tight">{item.label}</span>
                </button>
              )
            })}
          </div>
        </div>
      ))}
    </nav>
  )
}
