import Database from 'better-sqlite3'
import { readFileSync } from 'node:fs'
import { mkdirSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { app } from 'electron'

let db: Database.Database | null = null
let currentDbPath: string | null = null

function loadSchema(): string {
  // In production, the schema lives in `resources/` next to the app.
  const candidates = [
    join(app.getAppPath(), 'resources', 'schema.sql'),
    join(process.resourcesPath ?? '', 'resources', 'schema.sql'),
    join(process.cwd(), 'resources', 'schema.sql')
  ]
  for (const p of candidates) {
    try {
      if (existsSync(p)) return readFileSync(p, 'utf-8')
    } catch {
      // try next candidate
    }
  }
  throw new Error('schema.sql not found in any expected location')
}

const MIGRATIONS: Array<{ version: number; run: (db: Database.Database) => void }> = [
  {
    version: 1,
    run: (d) => {
      d.exec(loadSchema())
    }
  }
]

function applyMigrations(d: Database.Database): void {
  d.exec(`CREATE TABLE IF NOT EXISTS _migrations (
    version INTEGER PRIMARY KEY,
    applied_at INTEGER NOT NULL
  );`)
  const applied = new Set(
    d.prepare<[], { version: number }>('SELECT version FROM _migrations')
      .all()
      .map((r) => r.version)
  )
  const tx = d.transaction(() => {
    for (const m of MIGRATIONS) {
      if (applied.has(m.version)) continue
      m.run(d)
      d.prepare('INSERT INTO _migrations (version, applied_at) VALUES (?, ?)').run(
        m.version,
        Date.now()
      )
    }
  })
  tx()
}

export function openDb(workspaceRoot: string): Database.Database {
  const dbPath = join(workspaceRoot, '.mythic', 'mythic.db')
  if (db && currentDbPath === dbPath) return db
  if (db) {
    db.close()
    db = null
  }
  mkdirSync(dirname(dbPath), { recursive: true })
  const fresh = new Database(dbPath)
  fresh.pragma('journal_mode = WAL')
  fresh.pragma('foreign_keys = ON')
  applyMigrations(fresh)
  db = fresh
  currentDbPath = dbPath
  return db
}

export function getDb(): Database.Database {
  if (!db) throw new Error('Database not open. Open a workspace first.')
  return db
}

export function tryGetDb(): Database.Database | null {
  return db
}

export function closeDb(): void {
  if (db) {
    db.close()
    db = null
    currentDbPath = null
  }
}
