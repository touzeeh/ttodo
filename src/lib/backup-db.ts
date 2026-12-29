import { SCHEMA_VERSION, type PersistedData } from '../types/tracker'
import { migratePersistedData } from './schema'

const DB_NAME = 't-todo-backup-db'
const DB_VERSION = 1
const STORE_NAME = 'snapshots'
const SNAPSHOT_KEY = 'latest'
export const SECONDARY_BACKUP_KEY = 'btech-revision-tracker-backup-copy'

export interface AutoBackupRecord {
  savedAt: string
  version: number
  data: PersistedData
}

function openBackupDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null)
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME)
        }
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

/**
 * Keeps a rolling auto-backup snapshot in IndexedDB (plus a secondary
 * localStorage mirror key) so progress can be recovered if a primary write fails.
 */
export async function saveAutoBackupSnapshot(data: PersistedData): Promise<void> {
  const record: AutoBackupRecord = {
    savedAt: new Date().toISOString(),
    version: SCHEMA_VERSION,
    data,
  }

  try {
    window.localStorage.setItem(SECONDARY_BACKUP_KEY, JSON.stringify(record))
  } catch {
    // ignore secondary storage quota errors
  }

  const db = await openBackupDb()
  if (!db) return
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).put(record, SNAPSHOT_KEY)
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
    })
  } finally {
    db.close()
  }
}

export async function loadLatestAutoBackup(): Promise<AutoBackupRecord | null> {
  const db = await openBackupDb()
  if (db) {
    try {
      const found = await new Promise<AutoBackupRecord | null>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readonly')
        const req = tx.objectStore(STORE_NAME).get(SNAPSHOT_KEY)
        req.onsuccess = () => resolve((req.result as AutoBackupRecord) ?? null)
        req.onerror = () => resolve(null)
      })
      if (found && found.data) {
        const check = migratePersistedData(found.data, found.version ?? 0)
        if (check.ok) {
          return { savedAt: found.savedAt, version: SCHEMA_VERSION, data: check.value }
        }
      }
    } catch {
      // fall through to secondary localStorage key
    } finally {
      db.close()
    }
  }

  try {
    const raw = window.localStorage.getItem(SECONDARY_BACKUP_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<AutoBackupRecord>
    if (!parsed.data || typeof parsed.version !== 'number') return null
    const check = migratePersistedData(parsed.data, parsed.version)
    if (!check.ok) return null
    return {
      savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : new Date().toISOString(),
      version: SCHEMA_VERSION,
      data: check.value,
    }
  } catch {
    return null
  }
}
