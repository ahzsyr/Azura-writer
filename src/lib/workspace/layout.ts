/**
 * Workspace shell layout modes — session/UI only, never part of WriterDocument.
 */

export type WorkspaceLayoutId =
  | 'setup'
  | 'compose'
  | 'studio'
  | 'calligraphy'
  | 'present'

export type WorkspaceToolId = 'select' | 'text' | 'signature' | 'date'

export const WORKSPACE_LAYOUTS: Array<{
  id: WorkspaceLayoutId
  label: string
  description: string
}> = [
  { id: 'setup', label: 'Setup', description: 'Guided document creation' },
  { id: 'compose', label: 'Compose', description: 'Canvas-first layout design' },
  { id: 'studio', label: 'Studio', description: 'Full professional editor' },
  { id: 'calligraphy', label: 'Calligraphy', description: 'Arabic typography & realism' },
  { id: 'present', label: 'Present', description: 'Clean review & export preview' },
]

export const DEFAULT_WORKSPACE_LAYOUT: WorkspaceLayoutId = 'compose'

export function isWorkspaceLayoutId(v: unknown): v is WorkspaceLayoutId {
  return (
    v === 'setup' ||
    v === 'compose' ||
    v === 'studio' ||
    v === 'calligraphy' ||
    v === 'present'
  )
}

/** Layouts that keep normal chrome (not present/fullscreen). */
export function isChromeLayout(id: WorkspaceLayoutId): boolean {
  return id !== 'present'
}
