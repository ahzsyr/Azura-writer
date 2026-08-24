import { parseWriterFile } from '@/lib/document'
import { readLocal, removeLocal } from './storage'
import { projectRepository } from './projectRepository'

const MIGRATION_DONE_KEY = 'azura-writer:idb-migration-v1'
const BOOK_KEY_PREFIX = 'azura-writer:book:'

/**
 * One-time migration: move all `azura-writer:book:*` localStorage entries into IDB.
 * Safe to call on every app start — no-ops if already done.
 */
export async function migrateLocalStorageToIdb(): Promise<void> {
  if (typeof window === 'undefined') return
  try {
    if (localStorage.getItem(MIGRATION_DONE_KEY)) return
  } catch {
    return
  }

  const keys: string[] = []
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (k?.startsWith(BOOK_KEY_PREFIX)) keys.push(k)
    }
  } catch {
    return
  }

  const results = await Promise.allSettled(
    keys.map(async (key) => {
      const raw = readLocal(key)
      if (!raw) return
      try {
        const file = parseWriterFile(raw)
        const result = await projectRepository.save(file.document)
        if (result.ok) {
          removeLocal(key)
        }
      } catch {
        // Leave the localStorage entry intact if migration fails for a specific book.
      }
    }),
  )

  const allSucceeded = results.every((r) => r.status === 'fulfilled')
  if (allSucceeded) {
    try {
      localStorage.setItem(MIGRATION_DONE_KEY, '1')
    } catch {
      /* ignore */
    }
  }
}
