import type { WriterDocument } from '@/lib/document'
import { parseWriterFile, serializeWriterFile, toWriterFile } from '@/lib/document'
import type { RecentProjectMeta } from './recentProjects'
import { openAzuraDb } from './db'

export type ProjectSaveResult =
  | { ok: true; projectId: string }
  | { ok: false; error: string }

export type ProjectLoadResult =
  | { ok: true; document: WriterDocument }
  | { ok: false; error: string }

export class ProjectRepository {
  async save(doc: WriterDocument): Promise<ProjectSaveResult> {
    const projectId = doc.book?.id
    if (!projectId) return { ok: false, error: 'Document has no book id' }

    try {
      const file = toWriterFile(doc)
      const data = serializeWriterFile(file)
      const db = await openAzuraDb()
      await db.put('projects', {
        id: projectId,
        title: doc.book.title || doc.docName.replace(/\.wrdoc$/i, '') || 'Untitled',
        modifiedAt: doc.book.modifiedAt ? new Date(doc.book.modifiedAt).getTime() : Date.now(),
        data,
      })
      return { ok: true, projectId }
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : 'IDB write failed' }
    }
  }

  async load(projectId: string): Promise<ProjectLoadResult> {
    try {
      const db = await openAzuraDb()
      const record = await db.get('projects', projectId)
      if (!record) return { ok: false, error: `Project ${projectId} not found` }
      const file = parseWriterFile(record.data)
      return { ok: true, document: file.document }
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : 'IDB read failed' }
    }
  }

  async delete(projectId: string): Promise<void> {
    const db = await openAzuraDb()
    await db.delete('projects', projectId)
  }

  async list(): Promise<RecentProjectMeta[]> {
    try {
      const db = await openAzuraDb()
      const records = await db.getAllFromIndex('projects', 'by_modified')
      return records
        .sort((a, b) => b.modifiedAt - a.modifiedAt)
        .map((r) => ({
          id: r.id,
          title: r.title,
          modifiedAt: new Date(r.modifiedAt).toISOString(),
        }))
    } catch {
      return []
    }
  }

  async exists(projectId: string): Promise<boolean> {
    const db = await openAzuraDb()
    const count = await db.count('projects', projectId)
    return count > 0
  }
}

export const projectRepository = new ProjectRepository()
