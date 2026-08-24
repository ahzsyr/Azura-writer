import { openDB, type IDBPDatabase } from 'idb'

export interface ProjectRecord {
  id: string
  title: string
  modifiedAt: number
  /** Serialized WriterFile JSON */
  data: string
}

export interface AssetRecord {
  id: string
  projectId: string
  kind: 'font' | 'paper' | 'signature' | 'image'
  mime: string
  blob: Blob
}

export interface AzuraDB {
  projects: {
    key: string
    value: ProjectRecord
    indexes: { by_modified: number }
  }
  assets: {
    key: string
    value: AssetRecord
    indexes: { by_project: string }
  }
}

const DB_NAME = 'azura-writer'
const DB_VERSION = 1

let _db: IDBPDatabase<AzuraDB> | null = null

const upgradeDb = {
  upgrade(db: IDBPDatabase<AzuraDB>) {
    if (!db.objectStoreNames.contains('projects')) {
      const projects = db.createObjectStore('projects', { keyPath: 'id' })
      projects.createIndex('by_modified', 'modifiedAt')
    }
    if (!db.objectStoreNames.contains('assets')) {
      const assets = db.createObjectStore('assets', { keyPath: 'id' })
      assets.createIndex('by_project', 'projectId')
    }
  },
} as const

export async function openAzuraDb(): Promise<IDBPDatabase<AzuraDB>> {
  if (_db) return _db
  _db = await openDB<AzuraDB>(DB_NAME, DB_VERSION, upgradeDb)
  return _db
}

/** Override the default singleton (e.g. with a fake-indexeddb instance in tests). */
export function setDb(db: IDBPDatabase<AzuraDB>): void {
  _db = db
}

/** Reset the singleton (used in tests). */
export function resetDb(): void {
  _db = null
}
