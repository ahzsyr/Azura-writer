'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  DEFAULT_UI_THEME,
  UI_THEME_STORAGE_KEY,
  isUiThemeId,
  type UiThemeId,
} from '@/lib/theme/themes'

type ThemeContextValue = {
  theme: UiThemeId
  setTheme: (id: UiThemeId) => void
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

function applyTheme(id: UiThemeId) {
  if (typeof document === 'undefined') return
  document.documentElement.setAttribute('data-theme', id)
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<UiThemeId>(DEFAULT_UI_THEME)

  useEffect(() => {
    try {
      const stored = localStorage.getItem(UI_THEME_STORAGE_KEY)
      const id = isUiThemeId(stored) ? stored : DEFAULT_UI_THEME
      setThemeState(id)
      applyTheme(id)
    } catch {
      applyTheme(DEFAULT_UI_THEME)
    }
  }, [])

  const setTheme = useCallback((id: UiThemeId) => {
    setThemeState(id)
    applyTheme(id)
    try {
      localStorage.setItem(UI_THEME_STORAGE_KEY, id)
    } catch {
      /* ignore */
    }
  }, [])

  const value = useMemo(() => ({ theme, setTheme }), [theme, setTheme])

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useUiTheme() {
  const ctx = useContext(ThemeContext)
  if (!ctx) {
    throw new Error('useUiTheme must be used within ThemeProvider')
  }
  return ctx
}
