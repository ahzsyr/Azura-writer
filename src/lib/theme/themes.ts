export type UiThemeId = 'parchment' | 'ink' | 'slate' | 'olive'

export type UiTheme = {
  id: UiThemeId
  label: string
  description: string
  /** Swatch colors for the selector preview */
  swatch: [string, string, string]
}

export const UI_THEMES: UiTheme[] = [
  {
    id: 'parchment',
    label: 'Parchment',
    description: 'Warm paper studio',
    swatch: ['#f3efe6', '#f7f3ea', '#1c1917'],
  },
  {
    id: 'ink',
    label: 'Ink Night',
    description: 'Dark charcoal desk',
    swatch: ['#1a1c1e', '#242628', '#e8e4dc'],
  },
  {
    id: 'slate',
    label: 'Slate',
    description: 'Cool studio gray',
    swatch: ['#e8eaed', '#f1f3f5', '#1e293b'],
  },
  {
    id: 'olive',
    label: 'Olive Desk',
    description: 'Muted green workspace',
    swatch: ['#e8ebe3', '#f0f2ea', '#1f2a1c'],
  },
]

export const DEFAULT_UI_THEME: UiThemeId = 'parchment'
export const UI_THEME_STORAGE_KEY = 'azura-writer-ui-theme'

export function isUiThemeId(v: string | null | undefined): v is UiThemeId {
  return UI_THEMES.some((t) => t.id === v)
}
