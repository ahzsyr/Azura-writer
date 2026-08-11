'use client'

import { useState } from 'react'
import { Palette } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useUiTheme } from '@/hooks/useUiTheme'
import { UI_THEMES } from '@/lib/theme/themes'

export function ThemeSelector() {
  const { theme, setTheme } = useUiTheme()
  const [open, setOpen] = useState(false)
  const current = UI_THEMES.find((t) => t.id === theme) ?? UI_THEMES[0]!

  return (
    <div className="relative">
      <Button
        type="button"
        size="sm"
        variant="ghost"
        onClick={() => setOpen((v) => !v)}
        title={`Theme: ${current.label}`}
        aria-expanded={open}
        aria-haspopup="listbox"
      >
        <Palette className="h-3.5 w-3.5" />
        <span className="hidden lg:inline">{current.label}</span>
      </Button>
      {open && (
        <>
          <button
            type="button"
            className="fixed inset-0 z-40 cursor-default"
            aria-label="Close theme menu"
            onClick={() => setOpen(false)}
          />
          <div
            role="listbox"
            className="absolute right-0 top-full z-50 mt-1 w-56 rounded-lg border ui-border ui-panel-card py-1 shadow-lg"
          >
            <p className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider ui-muted">
              UI theme
            </p>
            {UI_THEMES.map((t) => {
              const on = t.id === theme
              return (
                <button
                  key={t.id}
                  type="button"
                  role="option"
                  aria-selected={on}
                  className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm transition-colors ${
                    on ? 'ui-accent' : 'hover:bg-[var(--panel-muted)]'
                  }`}
                  onClick={() => {
                    setTheme(t.id)
                    setOpen(false)
                  }}
                >
                  <span className="flex shrink-0 gap-0.5" aria-hidden>
                    {t.swatch.map((c) => (
                      <span
                        key={c}
                        className="h-3.5 w-3.5 rounded-sm border ui-border-strong"
                        style={{ background: c }}
                      />
                    ))}
                  </span>
                  <span className="min-w-0">
                    <span className="block font-medium leading-tight">{t.label}</span>
                    <span
                      className={`block text-[10px] leading-tight ${on ? 'opacity-80' : 'ui-muted'}`}
                    >
                      {t.description}
                    </span>
                  </span>
                </button>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
