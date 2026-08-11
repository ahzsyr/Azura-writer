import type { DocumentTemplate } from '@/lib/document/template'
import { readLocal, writeLocal, removeLocal } from '@/lib/persistence/storage'

const USER_TEMPLATES_KEY = 'azura-writer:user-templates'
const MAX_USER_TEMPLATES = 50

function readAll(): DocumentTemplate[] {
  const raw = readLocal(USER_TEMPLATES_KEY)
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed as DocumentTemplate[]
  } catch {
    return []
  }
}

function writeAll(templates: DocumentTemplate[]): void {
  writeLocal(USER_TEMPLATES_KEY, JSON.stringify(templates))
}

/** Persist a user template. If a template with the same id exists it is replaced. */
export function saveUserTemplate(tpl: DocumentTemplate): void {
  const all = readAll().filter((t) => t.id !== tpl.id)
  // Prepend (newest first), trim to max
  const updated = [tpl, ...all].slice(0, MAX_USER_TEMPLATES)
  writeAll(updated)
}

export function listUserTemplates(): DocumentTemplate[] {
  return readAll()
}

export function getUserTemplate(id: string): DocumentTemplate | undefined {
  return readAll().find((t) => t.id === id)
}

export function deleteUserTemplate(id: string): void {
  const all = readAll().filter((t) => t.id !== id)
  if (all.length === 0) {
    removeLocal(USER_TEMPLATES_KEY)
  } else {
    writeAll(all)
  }
}

/** Clear all user templates — used in tests. */
export function clearUserTemplates(): void {
  removeLocal(USER_TEMPLATES_KEY)
}
