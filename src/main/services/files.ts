import { readFile, writeFile, rename, unlink, mkdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { createHash } from 'node:crypto'
import { getCurrentWorkspace } from './workspace'

function assertInWorkspace(path: string): void {
  const ws = getCurrentWorkspace()
  if (!ws) throw new Error('No workspace open')
  const norm = path.replace(/\\/g, '/')
  const root = ws.root.replace(/\\/g, '/')
  if (!norm.startsWith(root)) {
    throw new Error(`Path is outside workspace: ${path}`)
  }
}

export async function readTextFile(path: string): Promise<string> {
  assertInWorkspace(path)
  return readFile(path, 'utf-8')
}

/**
 * Atomic write: write to tmp file, then rename. Survives crashes mid-save (§11.1).
 */
export async function writeTextFile(path: string, content: string): Promise<void> {
  assertInWorkspace(path)
  await mkdir(dirname(path), { recursive: true })
  const tmp = `${path}.tmp-${process.pid}-${Date.now()}`
  await writeFile(tmp, content, 'utf-8')
  await rename(tmp, path)
}

export async function createFile(path: string, content = ''): Promise<void> {
  assertInWorkspace(path)
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, content, { encoding: 'utf-8', flag: 'wx' })
}

export async function renameFile(from: string, to: string): Promise<void> {
  assertInWorkspace(from)
  assertInWorkspace(to)
  await mkdir(dirname(to), { recursive: true })
  await rename(from, to)
}

export async function deleteFile(path: string): Promise<void> {
  assertInWorkspace(path)
  await unlink(path)
}

export function hashContent(content: string): string {
  return createHash('sha1').update(content).digest('hex')
}

export function defaultNewFilePath(): string {
  const ws = getCurrentWorkspace()
  if (!ws) throw new Error('No workspace open')
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
  return join(ws.root, `untitled-${stamp}.md`)
}
