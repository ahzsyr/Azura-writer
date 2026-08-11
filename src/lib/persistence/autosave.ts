import type { WriterDocument } from '@/lib/document'
import {
  parseWriterFile,
  serializeWriterFile,
  toWriterFile,
} from '@/lib/document'
import { bookStorageKey, readLocal, writeLocal, type StorageResult } from './storage'
import { pushRecentProject } from './recentProjects'

export type AutosaveResult = StorageResult & { bookId?: string }

/** Persist a document snapshot keyed by book id. Updates recent projects on success. */
export function autosaveDocument(doc: WriterDocument): AutosaveResult {
  const bookId = doc.book?.id
  if (!bookId) return { ok: false, error: 'Missing book id' }
  const file = toWriterFile(doc)
  const json = serializeWriterFile(file)
  const result = writeLocal(bookStorageKey(bookId), json)
  if (!result.ok) return result
  pushRecentProject({
    id: bookId,
    title: doc.book.title || doc.docName.replace(/\.wrdoc$/i, '') || 'Untitled',
    modifiedAt: doc.book.modifiedAt || new Date().toISOString(),
  })
  return { ok: true, bookId }
}

export function loadAutosavedDocument(bookId: string): WriterDocument | null {
  const raw = readLocal(bookStorageKey(bookId))
  if (!raw) return null
  try {
    const file = parseWriterFile(raw)
    return file.document
  } catch {
    return null
  }
}
