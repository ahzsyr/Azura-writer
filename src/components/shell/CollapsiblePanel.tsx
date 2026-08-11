'use client'

import { useState, useEffect, type ReactNode } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'

interface Props {
  /** Heading text */
  title: string
  /** Optional right-side element (badge, count, toggle) */
  aside?: ReactNode
  children: ReactNode
  /** Default expanded state (used only on first render / if no storageKey) */
  defaultOpen?: boolean
  /** Persist open/close to localStorage under this key */
  storageKey?: string
  /** Extra classes on the outer wrapper */
  className?: string
  /** Size of the header text */
  size?: 'sm' | 'xs'
}

function readStorage(key: string, fallback: boolean): boolean {
  try {
    const v = localStorage.getItem(key)
    if (v === 'true') return true
    if (v === 'false') return false
  } catch {
    // ignore
  }
  return fallback
}

function writeStorage(key: string, value: boolean) {
  try {
    localStorage.setItem(key, String(value))
  } catch {
    // ignore
  }
}

export function CollapsiblePanel({
  title,
  aside,
  children,
  defaultOpen = true,
  storageKey,
  className,
  size = 'xs',
}: Props) {
  const [open, setOpen] = useState(() =>
    storageKey ? readStorage(storageKey, defaultOpen) : defaultOpen,
  )

  useEffect(() => {
    if (storageKey) writeStorage(storageKey, open)
  }, [open, storageKey])

  return (
    <div className={cn('flex flex-col', className)}>
      <button
        type="button"
        className="flex w-full items-center justify-between gap-1 rounded px-1 py-1 hover:bg-[var(--panel-muted)] transition-colors"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          {open ? (
            <ChevronDown className="h-3 w-3 shrink-0 ui-muted" />
          ) : (
            <ChevronRight className="h-3 w-3 shrink-0 ui-muted" />
          )}
          <span
            className={cn(
              'font-semibold uppercase tracking-[0.12em] ui-muted truncate',
              size === 'xs' ? 'text-[10px]' : 'text-[11px]',
            )}
          >
            {title}
          </span>
        </div>
        {aside && <div className="shrink-0">{aside}</div>}
      </button>
      {open && <div className="pt-1">{children}</div>}
    </div>
  )
}
