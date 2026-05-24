import { nanoid } from 'nanoid'
import { parseTags, tagNodeId, type ParsedTag } from '@shared/tags'
import { extractChapterTitle } from '@shared/bookFormat'
import type { EdgeKind, FileNodeRef, GraphEdge, GraphNode, NodeType } from '@shared/types'
import { getDb, tryGetDb } from './db'

interface NodeRow {
  id: string
  type: NodeType
  name: string
  metadata: string
  importance: number
  emotional_weight: number
  created_at: number
  updated_at: number
}

interface EdgeRow {
  id: string
  src: string
  dst: string
  kind: EdgeKind
  weight: number
  temporal_order: number | null
  metadata: string
}

function rowToNode(r: NodeRow): GraphNode {
  return {
    id: r.id,
    type: r.type,
    name: r.name,
    metadata: JSON.parse(r.metadata || '{}'),
    importance: r.importance,
    emotionalWeight: r.emotional_weight,
    createdAt: r.created_at,
    updatedAt: r.updated_at
  }
}

function rowToEdge(r: EdgeRow): GraphEdge {
  return {
    id: r.id,
    src: r.src,
    dst: r.dst,
    kind: r.kind,
    weight: r.weight,
    temporalOrder: r.temporal_order,
    metadata: JSON.parse(r.metadata || '{}')
  }
}

const graphChangeListeners = new Set<() => void>()
export function onGraphChanged(cb: () => void): () => void {
  graphChangeListeners.add(cb)
  return () => graphChangeListeners.delete(cb)
}
function notifyGraph(): void {
  for (const cb of graphChangeListeners) cb()
}

export function listNodes(): GraphNode[] {
  const db = tryGetDb()
  if (!db) return []
  const rows = db
    .prepare('SELECT * FROM nodes ORDER BY type ASC, name ASC')
    .all() as NodeRow[]
  return rows.map(rowToNode)
}

export function listEdges(): GraphEdge[] {
  const db = tryGetDb()
  if (!db) return []
  const rows = db.prepare('SELECT * FROM edges').all() as EdgeRow[]
  return rows.map(rowToEdge)
}

export function refsForNode(nodeId: string): FileNodeRef[] {
  const db = tryGetDb()
  if (!db) return []
  const rows = db
    .prepare(
      'SELECT file_path as filePath, node_id as nodeId, line, col FROM file_node_refs WHERE node_id = ? ORDER BY file_path, line'
    )
    .all(nodeId) as FileNodeRef[]
  return rows
}

export function findNodeByTypeName(type: NodeType, name: string): GraphNode | null {
  const db = getDb()
  const row = db
    .prepare('SELECT * FROM nodes WHERE id = ?')
    .get(tagNodeId(type, name)) as NodeRow | undefined
  return row ? rowToNode(row) : null
}

function upsertNode(type: NodeType, name: string): string {
  const db = getDb()
  const id = tagNodeId(type, name)
  const now = Date.now()
  db.prepare(
    `INSERT INTO nodes (id, type, name, metadata, importance, emotional_weight, created_at, updated_at)
     VALUES (?, ?, ?, '{}', 0, 0, ?, ?)
     ON CONFLICT(id) DO UPDATE SET name = excluded.name, updated_at = excluded.updated_at`
  ).run(id, type, name, now, now)
  return id
}

function upsertEdge(src: string, dst: string, kind: EdgeKind, weight = 1): void {
  if (src === dst) return
  const db = getDb()
  const id = `${kind}:${src}->${dst}`
  db.prepare(
    `INSERT INTO edges (id, src, dst, kind, weight, temporal_order, metadata)
     VALUES (?, ?, ?, ?, ?, NULL, '{}')
     ON CONFLICT(id) DO UPDATE SET weight = edges.weight + excluded.weight`
  ).run(id, src, dst, kind, weight)
}

const CHAR_ATTR_PATTERNS: Array<{ attribute: string; regex: RegExp }> = [
  { attribute: 'hair-color', regex: /\b(?:has|had|with)\s+([a-z]+)\s+hair\b/i },
  { attribute: 'eye-color', regex: /\b(?:has|had|with)\s+([a-z]+)\s+eyes\b/i },
  { attribute: 'age', regex: /\b(?:is|was)\s+(\d{1,3})\s+(?:years?\s+old)\b/i },
  { attribute: 'profession', regex: /\b(?:is|was)\s+(?:a|an)\s+([a-z]+(?:\s+[a-z]+)?)\b/i }
]

/**
 * Reindex a single file's graph contribution. Removes prior refs and edges for the file,
 * then re-parses tags and re-inserts. Idempotent.
 */
export function reindexFile(filePath: string, content: string): void {
  const db = getDb()
  const tags = parseTags(content)
  const now = Date.now()

  const tx = db.transaction(() => {
    db.prepare('DELETE FROM file_node_refs WHERE file_path = ?').run(filePath)
    db.prepare('DELETE FROM character_attributes WHERE file_path = ?').run(filePath)
    db.prepare(
      'INSERT INTO files (path, hash, updated_at) VALUES (?, NULL, ?) ON CONFLICT(path) DO UPDATE SET updated_at = excluded.updated_at'
    ).run(filePath, now)

    const fileNodeIds = new Set<string>()
    for (const t of tags) {
      const id = upsertNode(t.type, t.name)
      fileNodeIds.add(id)
      db.prepare(
        `INSERT OR IGNORE INTO file_node_refs (file_path, node_id, line, col) VALUES (?, ?, ?, ?)`
      ).run(filePath, id, t.line, t.col)
    }

    // Co-occurrence edges: characters that appear in the same file relate_to each other.
    // Themes and locations attach to characters via mentions/appears_in.
    const charIds = tags.filter((t) => t.type === 'character').map((t) => tagNodeId('character', t.name))
    const uniqueChars = Array.from(new Set(charIds))
    for (let i = 0; i < uniqueChars.length; i++) {
      for (let j = i + 1; j < uniqueChars.length; j++) {
        upsertEdge(uniqueChars[i], uniqueChars[j], 'relates_to')
        upsertEdge(uniqueChars[j], uniqueChars[i], 'relates_to')
      }
    }
    for (const t of tags) {
      if (t.type === 'theme' || t.type === 'location' || t.type === 'object') {
        const themeId = tagNodeId(t.type, t.name)
        for (const c of uniqueChars) {
          upsertEdge(c, themeId, 'mentions')
        }
      }
      if (t.type === 'scene') {
        const sceneId = tagNodeId('scene', t.name)
        for (const c of uniqueChars) {
          upsertEdge(c, sceneId, 'appears_in')
        }
      }
    }

    extractCharacterAttributes(filePath, content, tags)

    // Index chapter heading as a graph node.
    const chapterTitle = extractChapterTitle(content, filePath.split(/[/\\]/).pop() ?? 'chapter')
    if (chapterTitle) {
      const chapterId = upsertNode('chapter', chapterTitle)
      const headingLine = content.split(/\r?\n/).findIndex((l) => /^#\s+/.test(l.trim()))
      db.prepare(
        `INSERT OR IGNORE INTO file_node_refs (file_path, node_id, line, col) VALUES (?, ?, ?, ?)`
      ).run(filePath, chapterId, Math.max(0, headingLine), 0)
    }
  })
  tx()
  notifyGraph()
}

/**
 * Heuristic attribute extraction. Finds patterns like "@Aria has blue eyes" within
 * a few lines/tokens of a character mention. Used by the Continuity Inspector's
 * structural fallback to flag contradictions even without an LLM.
 */
function extractCharacterAttributes(filePath: string, content: string, tags: ParsedTag[]): void {
  const db = getDb()
  const lines = content.split(/\r?\n/)
  const insert = db.prepare(
    `INSERT INTO character_attributes (id, character_id, attribute, value, file_path, line, scene_order, recorded_at)
     VALUES (?, ?, ?, ?, ?, ?, NULL, ?)`
  )
  const now = Date.now()
  const charTags = tags.filter((t) => t.type === 'character')
  for (const ct of charTags) {
    // Search the same line + next 2 lines for attribute patterns near this character.
    const window = lines.slice(ct.line, Math.min(ct.line + 3, lines.length)).join(' ')
    for (const pat of CHAR_ATTR_PATTERNS) {
      const m = pat.regex.exec(window)
      if (m && m[1]) {
        const characterId = tagNodeId('character', ct.name)
        insert.run(
          nanoid(),
          characterId,
          pat.attribute,
          m[1].toLowerCase(),
          filePath,
          ct.line,
          now
        )
      }
    }
  }
}

export function renameNode(nodeId: string, newName: string): void {
  const db = getDb()
  const row = db.prepare('SELECT * FROM nodes WHERE id = ?').get(nodeId) as NodeRow | undefined
  if (!row) throw new Error(`Node not found: ${nodeId}`)
  const newId = tagNodeId(row.type, newName)
  const now = Date.now()
  const tx = db.transaction(() => {
    if (newId !== nodeId) {
      // Insert new id, copy edges/refs, delete old.
      db.prepare(
        `INSERT INTO nodes (id, type, name, metadata, importance, emotional_weight, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET name = excluded.name, updated_at = excluded.updated_at`
      ).run(
        newId,
        row.type,
        newName,
        row.metadata,
        row.importance,
        row.emotional_weight,
        row.created_at,
        now
      )
      db.prepare('UPDATE file_node_refs SET node_id = ? WHERE node_id = ?').run(newId, nodeId)
      db.prepare('UPDATE edges SET src = ? WHERE src = ?').run(newId, nodeId)
      db.prepare('UPDATE edges SET dst = ? WHERE dst = ?').run(newId, nodeId)
      db.prepare('UPDATE character_attributes SET character_id = ? WHERE character_id = ?').run(
        newId,
        nodeId
      )
      db.prepare('DELETE FROM nodes WHERE id = ?').run(nodeId)
    } else {
      db.prepare('UPDATE nodes SET name = ?, updated_at = ? WHERE id = ?').run(newName, now, nodeId)
    }
  })
  tx()
  notifyGraph()
}
