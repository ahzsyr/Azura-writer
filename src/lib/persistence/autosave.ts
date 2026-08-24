import type { WriterDocument } from '@/lib/document'
import { parseWriterFile, serializeWriterFile, toWriterFile } from '@/lib/document'
import { bookStorageKey, readLocal, writeLocal, type StorageResult } from './storage'
import { pushRecentProject } from './recentProjects'
import { projectRepository } from './projectRepository'
import { WriteQueue } from './writeQueue'

export type AutosaveResult = StorageResult & { bookId?: string }

const queue = new WriteQueue()

/**
 * Async autosave using ProjectRepository (IndexedDB).
 * Writes are serialized via a write queue — no stale overlapping writes.
 */
export function autosaveDocumentAsync(doc: WriterDocument): Promise<AutosaveResult> {
  const bookId = doc.book?.id
  if (!bookId) return Promise.resolve({ ok: false, error: 'Missing book id' })

  return queue.enqueue(async () => {
    const result = await projectRepository.save(doc)
    if (!result.ok) throw new Error(result.error)
    pushRecentProject({
      id: bookId,
      title: doc.book.title || doc.docName.replace(/\.wrdoc$/i, '') || 'Untitled',
      modifiedAt: doc.book.modifiedAt || new Date().toISOString(),
    })
  }).then(
    () => ({ ok: true, bookId } as AutosaveResult),
    (e) => ({
      ok: false,
      error: e instanceof Error ? e.message : 'Autosave failed',
    } as AutosaveResult),
  )
}

/**
 * Synchronous localStorage autosave — kept for legacy in-session Cmd+S flows
 * and SSR compatibility. Will be removed once IDB migration is complete.
 * @deprecated Prefer autosaveDocumentAsync
 */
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
