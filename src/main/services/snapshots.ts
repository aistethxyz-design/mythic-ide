import { nanoid } from 'nanoid'
import { readFile, writeFile } from 'node:fs/promises'
import type { Snapshot } from '@shared/types'
import { getDb, tryGetDb } from './db'

interface SnapshotRow {
  id: string
  file_path: string
  content: Buffer
  created_at: number
  label: string | null
}

const MAX_SNAPSHOTS_PER_FILE = 50

function rowToSnapshot(r: SnapshotRow): Snapshot {
  const text = r.content.toString('utf-8')
  return {
    id: r.id,
    filePath: r.file_path,
    createdAt: r.created_at,
    label: r.label,
    contentPreview: text.slice(0, 240)
  }
}

export async function createSnapshot(filePath: string, label?: string): Promise<Snapshot> {
  const content = await readFile(filePath)
  const db = getDb()
  const id = nanoid()
  const now = Date.now()
  db.prepare(
    'INSERT INTO snapshots (id, file_path, content, created_at, label) VALUES (?, ?, ?, ?, ?)'
  ).run(id, filePath, content, now, label ?? null)
  // Trim history per file.
  db.prepare(
    `DELETE FROM snapshots WHERE file_path = ? AND id NOT IN (
       SELECT id FROM snapshots WHERE file_path = ? ORDER BY created_at DESC LIMIT ?
     )`
  ).run(filePath, filePath, MAX_SNAPSHOTS_PER_FILE)
  return {
    id,
    filePath,
    createdAt: now,
    label: label ?? null,
    contentPreview: content.toString('utf-8').slice(0, 240)
  }
}

export function listSnapshots(filePath?: string): Snapshot[] {
  const db = tryGetDb()
  if (!db) return []
  const rows = filePath
    ? (db
        .prepare('SELECT * FROM snapshots WHERE file_path = ? ORDER BY created_at DESC')
        .all(filePath) as SnapshotRow[])
    : (db
        .prepare('SELECT * FROM snapshots ORDER BY created_at DESC LIMIT 200')
        .all() as SnapshotRow[])
  return rows.map(rowToSnapshot)
}

export async function restoreSnapshot(id: string): Promise<void> {
  const db = getDb()
  const row = db.prepare('SELECT * FROM snapshots WHERE id = ?').get(id) as SnapshotRow | undefined
  if (!row) throw new Error('Snapshot not found')
  // Take a "pre-restore" snapshot first so the restore itself is reversible.
  try {
    const current = await readFile(row.file_path)
    db.prepare(
      'INSERT INTO snapshots (id, file_path, content, created_at, label) VALUES (?, ?, ?, ?, ?)'
    ).run(nanoid(), row.file_path, current, Date.now(), 'before-restore')
  } catch {
    // file may not exist yet; ignore
  }
  await writeFile(row.file_path, row.content)
}
