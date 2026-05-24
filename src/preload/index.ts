import { contextBridge, ipcRenderer } from 'electron'
import type {
  AppSettings,
  BookDesignResult,
  BookLogicResult,
  BookOutline,
  Diagnostic,
  FileNodeRef,
  FileTreeEntry,
  GraphEdge,
  GraphNode,
  MythicApi,
  RunInspectorResult,
  Snapshot,
  WorkspaceInfo
} from '../shared/types'

const api: MythicApi = {
  workspace: {
    openDialog: () => ipcRenderer.invoke('workspace:openDialog') as Promise<WorkspaceInfo | null>,
    open: (path) => ipcRenderer.invoke('workspace:open', path) as Promise<WorkspaceInfo | null>,
    current: () => ipcRenderer.invoke('workspace:current') as Promise<WorkspaceInfo | null>,
    tree: () => ipcRenderer.invoke('workspace:tree') as Promise<FileTreeEntry | null>
  },
  files: {
    read: (path) => ipcRenderer.invoke('files:read', path) as Promise<string>,
    write: (path, content) =>
      ipcRenderer.invoke('files:write', path, content) as Promise<void>,
    create: (path, content) =>
      ipcRenderer.invoke('files:create', path, content) as Promise<void>,
    rename: (from, to) => ipcRenderer.invoke('files:rename', from, to) as Promise<void>,
    delete: (path) => ipcRenderer.invoke('files:delete', path) as Promise<void>
  },
  graph: {
    list: () => ipcRenderer.invoke('graph:list') as Promise<GraphNode[]>,
    refsFor: (id) => ipcRenderer.invoke('graph:refs', id) as Promise<FileNodeRef[]>,
    edges: () => ipcRenderer.invoke('graph:edges') as Promise<GraphEdge[]>,
    renameNode: (id, newName) =>
      ipcRenderer.invoke('graph:renameNode', id, newName) as Promise<void>
  },
  diagnostics: {
    forFile: (path) =>
      ipcRenderer.invoke('diagnostics:forFile', path) as Promise<Diagnostic[]>,
    clearForFile: (path) =>
      ipcRenderer.invoke('diagnostics:clearForFile', path) as Promise<void>
  },
  ai: {
    runContinuityInspector: (path) =>
      ipcRenderer.invoke('ai:runContinuityInspector', path) as Promise<RunInspectorResult>,
    runBookDesignAnalyzer: (path) =>
      ipcRenderer.invoke('ai:runBookDesignAnalyzer', path) as Promise<BookDesignResult>,
    runBookLogicChecker: () =>
      ipcRenderer.invoke('ai:runBookLogicChecker') as Promise<BookLogicResult>,
    setApiKey: (provider, key) =>
      ipcRenderer.invoke('ai:setApiKey', provider, key) as Promise<void>,
    hasApiKey: (provider) =>
      ipcRenderer.invoke('ai:hasApiKey', provider) as Promise<boolean>
  },
  book: {
    outline: () => ipcRenderer.invoke('book:outline') as Promise<BookOutline | null>
  },
  snapshots: {
    list: (path) => ipcRenderer.invoke('snapshots:list', path) as Promise<Snapshot[]>,
    restore: (id) => ipcRenderer.invoke('snapshots:restore', id) as Promise<void>,
    create: (path, label) =>
      ipcRenderer.invoke('snapshots:create', path, label) as Promise<Snapshot>
  },
  settings: {
    get: () => ipcRenderer.invoke('settings:get') as Promise<AppSettings>,
    update: (patch) =>
      ipcRenderer.invoke('settings:update', patch) as Promise<AppSettings>
  },
  events: {
    onGraphChanged: (cb) => {
      const handler = (): void => cb()
      ipcRenderer.on('graph:changed', handler)
      return () => ipcRenderer.removeListener('graph:changed', handler)
    },
    onDiagnosticsChanged: (cb) => {
      const handler = (_e: unknown, path: string): void => cb(path)
      ipcRenderer.on('diagnostics:changed', handler)
      return () => ipcRenderer.removeListener('diagnostics:changed', handler)
    },
    onWorkspaceChanged: (cb) => {
      const handler = (_e: unknown, ws: WorkspaceInfo | null): void => cb(ws)
      ipcRenderer.on('workspace:changed', handler)
      return () => ipcRenderer.removeListener('workspace:changed', handler)
    }
  }
}

contextBridge.exposeInMainWorld('mythic', api)
