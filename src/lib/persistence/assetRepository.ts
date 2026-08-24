import { type AssetRecord, openAzuraDb } from './db'

export type AssetKind = AssetRecord['kind']

export class AssetRepository {
  /** Store a blob and return its id. Re-uses existing entry if same id. */
  async store(asset: AssetRecord): Promise<string> {
    const db = await openAzuraDb()
    await db.put('assets', asset)
    return asset.id
  }

  async get(id: string): Promise<AssetRecord | undefined> {
    const db = await openAzuraDb()
    return db.get('assets', id)
  }

  async delete(id: string): Promise<void> {
    const db = await openAzuraDb()
    await db.delete('assets', id)
  }

  async listByProject(projectId: string): Promise<AssetRecord[]> {
    const db = await openAzuraDb()
    return db.getAllFromIndex('assets', 'by_project', projectId)
  }

  async deleteByProject(projectId: string): Promise<void> {
    const records = await this.listByProject(projectId)
    await Promise.all(records.map((r) => this.delete(r.id)))
  }

  /**
   * Resolve an asset id to a data URL.
   * Phase A compatibility adapter — callers (SvgRenderer, FontLoader) keep receiving data URLs
   * and do not need to change. Blob URLs can replace this later without changing the interface.
   */
  async resolveDataUrl(id: string): Promise<string | null> {
    const record = await this.get(id)
    if (!record) return null
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result as string)
      reader.onerror = () => reject(reader.error)
      reader.readAsDataURL(record.blob)
    })
  }
}

export const assetRepository = new AssetRepository()
