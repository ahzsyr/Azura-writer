const PREFIX = 'azura-writer'

export function bookStorageKey(bookId: string): string {
  return `${PREFIX}:book:${bookId}`
}

export function recentProjectsKey(): string {
  return `${PREFIX}:recent`
}

export type StorageResult =
  | { ok: true }
  | { ok: false; error: string }

/** In-memory fallback for SSR / Vitest (Node) when localStorage is unavailable. */
const memory = new Map<string, string>()

function getStore(): Storage | null {
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage
  } catch {
    return null
  }
}

export function readLocal(key: string): string | null {
  const store = getStore()
  if (store) {
    try {
      return store.getItem(key)
    } catch {
      return memory.get(key) ?? null
    }
  }
  return memory.get(key) ?? null
}

export function writeLocal(key: string, value: string): StorageResult {
  const store = getStore()
  if (store) {
    try {
      store.setItem(key, value)
      memory.set(key, value)
      return { ok: true }
    } catch (e) {
      memory.set(key, value)
      return {
        ok: false,
        error: e instanceof Error ? e.message : 'localStorage write failed',
      }
    }
  }
  memory.set(key, value)
  return { ok: true }
}

export function removeLocal(key: string): void {
  memory.delete(key)
  const store = getStore()
  if (!store) return
  try {
    store.removeItem(key)
  } catch {
    /* ignore */
  }
}

/** Test helper — wipe memory fallback. */
export function clearMemoryStore(): void {
  memory.clear()
}
