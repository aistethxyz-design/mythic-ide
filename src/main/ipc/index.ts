import { BrowserWindow, ipcMain } from 'electron'
import {
  closeCurrentWorkspace,
  getCurrentWorkspace,
  getTree,
  onWorkspaceChanged,
  openWorkspaceAtPath,
  openWorkspaceDialog
} from '../services/workspace'
import {
  createFile,
  deleteFile,
  readTextFile,
  renameFile,
  writeTextFile
} from '../services/files'
import {
  listEdges,
  listNodes,
  onGraphChanged,
  refsForNode,
  reindexFile,
  renameNode
} from '../services/graph'
import {
  clearForFile,
  listForFile,
  onDiagnosticsChanged
} from '../services/diagnostics'
import {
  createSnapshot,
  listSnapshots,
  restoreSnapshot
} from '../services/snapshots'
import {
  getSettings,
  hasApiKey,
  recordRecentWorkspace,
  setApiKey,
  updateSettings
} from '../services/settings'
import { runContinuityInspector } from '../agents/continuityInspector'
import { runBookDesignAnalyzer } from '../agents/bookDesignAnalyzer'
import { runBookLogicChecker } from '../agents/bookLogicChecker'
import { buildBookOutline } from '../services/bookStructure'
import type { AppSettings, WorkspaceInfo } from '@shared/types'

function broadcast(channel: string, ...args: unknown[]): void {
  for (const w of BrowserWindow.getAllWindows()) {
    w.webContents.send(channel, ...args)
  }
}

let listenersWired = false

function wireBroadcastListeners(): void {
  if (listenersWired) return
  listenersWired = true
  onGraphChanged(() => broadcast('graph:changed'))
  onDiagnosticsChanged((path) => broadcast('diagnostics:changed', path))
  onWorkspaceChanged((ws: WorkspaceInfo | null) => broadcast('workspace:changed', ws))
}

export function registerIpc(): void {
  wireBroadcastListeners()

  ipcMain.handle('workspace:openDialog', async () => {
    const ws = await openWorkspaceDialog()
    if (ws) await recordRecentWorkspace(ws.root)
    return ws
  })
  ipcMain.handle('workspace:open', async (_e, path: string) => {
    const ws = openWorkspaceAtPath(path)
    await recordRecentWorkspace(ws.root)
    return ws
  })
  ipcMain.handle('workspace:current', () => getCurrentWorkspace())
  ipcMain.handle('workspace:tree', () => getTree())
  ipcMain.handle('workspace:close', () => {
    closeCurrentWorkspace()
  })

  ipcMain.handle('files:read', (_e, path: string) => readTextFile(path))
  ipcMain.handle('files:write', async (_e, path: string, content: string) => {
    await writeTextFile(path, content)
    try {
      reindexFile(path, content)
    } catch (e) {
      console.error('[ipc] reindex failed', e)
    }
  })
  ipcMain.handle('files:create', async (_e, path: string, content?: string) => {
    await createFile(path, content ?? '')
    try {
      reindexFile(path, content ?? '')
    } catch {
      // workspace might not be open; ignore
    }
  })
  ipcMain.handle('files:rename', (_e, from: string, to: string) => renameFile(from, to))
  ipcMain.handle('files:delete', (_e, path: string) => deleteFile(path))

  ipcMain.handle('graph:list', () => listNodes())
  ipcMain.handle('graph:refs', (_e, id: string) => refsForNode(id))
  ipcMain.handle('graph:edges', () => listEdges())
  ipcMain.handle('graph:renameNode', (_e, id: string, newName: string) => renameNode(id, newName))

  ipcMain.handle('diagnostics:forFile', (_e, path: string) => listForFile(path))
  ipcMain.handle('diagnostics:clearForFile', (_e, path: string) => clearForFile(path))

  ipcMain.handle('ai:runContinuityInspector', (_e, path: string) =>
    runContinuityInspector(path)
  )
  ipcMain.handle('ai:runBookDesignAnalyzer', async (_e, path: string) => {
    const text = await readTextFile(path)
    return runBookDesignAnalyzer(path, text)
  })
  ipcMain.handle('ai:runBookLogicChecker', () => runBookLogicChecker())

  ipcMain.handle('book:outline', () => buildBookOutline())
  ipcMain.handle('ai:setApiKey', (_e, provider: 'openai' | 'anthropic', key: string) =>
    setApiKey(provider, key)
  )
  ipcMain.handle('ai:hasApiKey', (_e, provider: 'openai' | 'anthropic') => hasApiKey(provider))

  ipcMain.handle('snapshots:list', (_e, path?: string) => listSnapshots(path))
  ipcMain.handle('snapshots:create', (_e, path: string, label?: string) =>
    createSnapshot(path, label)
  )
  ipcMain.handle('snapshots:restore', (_e, id: string) => restoreSnapshot(id))

  ipcMain.handle('settings:get', () => getSettings())
  ipcMain.handle('settings:update', (_e, patch: Partial<AppSettings>) => updateSettings(patch))
}
