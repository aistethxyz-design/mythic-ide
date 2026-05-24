import { nanoid } from 'nanoid'
import type { Diagnostic } from '@shared/types'
import { getDb, tryGetDb } from './db'

interface DiagRow {
  id: string
  file_path: string
  line: number
  col: number
  end_line: number | null
  end_col: number | null
  severity: Diagnostic['severity']
  source: string
  message: string
  fix_suggestion: string | null
  created_at: number
}

function rowToDiag(r: DiagRow): Diagnostic {
  return {
    id: r.id,
    filePath: r.file_path,
    line: r.line,
    col: r.col,
    endLine: r.end_line ?? undefined,
    endCol: r.end_col ?? undefined,
    severity: r.severity,
    source: r.source,
    message: r.message,
    fixSuggestion: r.fix_suggestion ?? undefined,
    createdAt: r.created_at
  }
}

const listeners = new Set<(path: string) => void>()
export function onDiagnosticsChanged(cb: (path: string) => void): () => void {
  listeners.add(cb)
  return () => listeners.delete(cb)
}
function notify(path: string): void {
  for (const l of listeners) l(path)
}

export function listForFile(filePath: string): Diagnostic[] {
  const db = tryGetDb()
  if (!db) return []
  const rows = db
    .prepare('SELECT * FROM diagnostics WHERE file_path = ? ORDER BY line, col')
    .all(filePath) as DiagRow[]
  return rows.map(rowToDiag)
}

export function clearForFile(filePath: string, source?: string): void {
  const db = tryGetDb()
  if (!db) return
  if (source) {
    db.prepare('DELETE FROM diagnostics WHERE file_path = ? AND source = ?').run(filePath, source)
  } else {
    db.prepare('DELETE FROM diagnostics WHERE file_path = ?').run(filePath)
  }
  notify(filePath)
}

export function replaceDiagnostics(
  filePath: string,
  source: string,
  diags: Omit<Diagnostic, 'id' | 'createdAt' | 'filePath'>[]
): Diagnostic[] {
  const db = getDb()
  const now = Date.now()
  const out: Diagnostic[] = []
  const tx = db.transaction(() => {
    db.prepare('DELETE FROM diagnostics WHERE file_path = ? AND source = ?').run(filePath, source)
    const stmt = db.prepare(
      `INSERT INTO diagnostics
       (id, file_path, line, col, end_line, end_col, severity, source, message, fix_suggestion, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    for (const d of diags) {
      const id = nanoid()
      stmt.run(
        id,
        filePath,
        d.line,
        d.col,
        d.endLine ?? null,
        d.endCol ?? null,
        d.severity,
        d.source,
        d.message,
        d.fixSuggestion ?? null,
        now
      )
      out.push({ ...d, id, createdAt: now, filePath })
    }
  })
  tx()
  notify(filePath)
  return out
}
