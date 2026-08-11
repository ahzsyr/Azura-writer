import { readLocal, recentProjectsKey, writeLocal } from './storage'

export type RecentProjectMeta = {
  id: string
  title: string
  modifiedAt: string
}

const MAX_RECENT = 20

export function listRecentProjects(): RecentProjectMeta[] {
  const raw = readLocal(recentProjectsKey())
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw) as RecentProjectMeta[]
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((p) => p && typeof p.id === 'string' && typeof p.title === 'string')
      .sort((a, b) => (a.modifiedAt < b.modifiedAt ? 1 : -1))
  } catch {
    return []
  }
}

export function pushRecentProject(meta: RecentProjectMeta): void {
  const prev = listRecentProjects().filter((p) => p.id !== meta.id)
  const next = [meta, ...prev].slice(0, MAX_RECENT)
  writeLocal(recentProjectsKey(), JSON.stringify(next))
}

export function clearRecentProjects(): void {
  writeLocal(recentProjectsKey(), JSON.stringify([]))
}
