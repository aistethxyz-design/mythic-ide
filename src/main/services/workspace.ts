import { dialog } from 'electron'
import { mkdirSync, readdirSync, statSync, existsSync } from 'node:fs'
import { basename, join, relative, sep } from 'node:path'
import type { FileTreeEntry, WorkspaceInfo } from '@shared/types'
import { closeDb, openDb } from './db'

let current: WorkspaceInfo | null = null
const listeners = new Set<(ws: WorkspaceInfo | null) => void>()

export function onWorkspaceChanged(cb: (ws: WorkspaceInfo | null) => void): () => void {
  listeners.add(cb)
  return () => listeners.delete(cb)
}

function notify(): void {
  for (const l of listeners) l(current)
}

export function getCurrentWorkspace(): WorkspaceInfo | null {
  return current
}

export async function openWorkspaceDialog(): Promise<WorkspaceInfo | null> {
  const r = await dialog.showOpenDialog({
    properties: ['openDirectory', 'createDirectory'],
    title: 'Open or create a Mythic workspace'
  })
  if (r.canceled || r.filePaths.length === 0) return null
  return openWorkspaceAtPath(r.filePaths[0])
}

export function openWorkspaceAtPath(root: string): WorkspaceInfo {
  mkdirSync(join(root, '.mythic'), { recursive: true })
  openDb(root)
  current = { root, name: basename(root), openedAt: Date.now() }
  notify()
  return current
}

export function closeCurrentWorkspace(): void {
  closeDb()
  current = null
  notify()
}

const IGNORED_DIRS = new Set(['.mythic', 'node_modules', '.git', '.idea', '.vscode'])

function walk(root: string, dir: string): FileTreeEntry {
  const stat = statSync(dir)
  const name = dir === root ? basename(root) : basename(dir)
  if (!stat.isDirectory()) {
    return { name, path: dir, isDir: false }
  }
  const entries: FileTreeEntry[] = []
  const items = readdirSync(dir)
    .filter((n) => !IGNORED_DIRS.has(n) && !n.startsWith('.'))
    .sort((a, b) => a.localeCompare(b))
  for (const item of items) {
    const full = join(dir, item)
    try {
      const s = statSync(full)
      if (s.isDirectory()) {
        entries.push(walk(root, full))
      } else if (item.endsWith('.md') || item.endsWith('.markdown') || item.endsWith('.txt')) {
        entries.push({ name: item, path: full, isDir: false })
      }
    } catch {
      // skip unreadable
    }
  }
  entries.sort((a, b) => {
    if (a.isDir !== b.isDir) return a.isDir ? -1 : 1
    return a.name.localeCompare(b.name)
  })
  return { name, path: dir, isDir: true, children: entries }
}

export function getTree(): FileTreeEntry | null {
  if (!current) return null
  if (!existsSync(current.root)) return null
  return walk(current.root, current.root)
}

export function relativeToWorkspace(path: string): string {
  if (!current) return path
  const r = relative(current.root, path)
  return r.split(sep).join('/')
}
