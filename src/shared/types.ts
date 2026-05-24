export type NodeType =
  | 'character'
  | 'scene'
  | 'chapter'
  | 'location'
  | 'theme'
  | 'object'

export interface GraphNode {
  id: string
  type: NodeType
  name: string
  metadata: Record<string, unknown>
  importance: number
  emotionalWeight: number
  createdAt: number
  updatedAt: number
}

export type EdgeKind =
  | 'mentions'
  | 'appears_in'
  | 'relates_to'
  | 'causes'
  | 'foreshadows'

export interface GraphEdge {
  id: string
  src: string
  dst: string
  kind: EdgeKind
  weight: number
  temporalOrder: number | null
  metadata: Record<string, unknown>
}

export interface FileNodeRef {
  filePath: string
  nodeId: string
  line: number
  col: number
}

export interface Snapshot {
  id: string
  filePath: string
  createdAt: number
  label: string | null
  contentPreview: string
}

export type DiagnosticSeverity = 'info' | 'hint' | 'warning' | 'error'

export interface Diagnostic {
  id: string
  filePath: string
  line: number
  col: number
  endLine?: number
  endCol?: number
  severity: DiagnosticSeverity
  source: string
  message: string
  fixSuggestion?: string
  createdAt: number
}

export interface FileTreeEntry {
  name: string
  path: string
  isDir: boolean
  children?: FileTreeEntry[]
}

export interface WorkspaceInfo {
  root: string
  name: string
  openedAt: number
}

export interface AppSettings {
  theme: 'dark' | 'light'
  autosaveMs: number
  aiProvider: 'openai' | 'anthropic' | 'none'
  aiModel: string
  recentWorkspaces: string[]
}

export interface RunInspectorResult {
  diagnostics: Diagnostic[]
  ranAt: number
  source: 'llm' | 'structural'
}

export interface OutlineScene {
  id: string
  label: string
  line: number
  mood?: string
}

export interface OutlineChapter {
  id: string
  order: number
  title: string
  filePath: string
  wordCount: number
  scenes: OutlineScene[]
}

export interface BookOutline {
  title: string
  totalWords: number
  chapters: OutlineChapter[]
}

export interface DesignReport {
  typography: string[]
  structure: string[]
  pacing: string[]
  recommendations: string[]
}

export interface BookDesignResult {
  diagnostics: Diagnostic[]
  report: DesignReport
  ranAt: number
  source: 'llm' | 'structural'
}

export interface BookLogicResult {
  diagnostics: Diagnostic[]
  ranAt: number
  source: 'llm' | 'structural'
  summary: string
}

export interface MythicApi {
  workspace: {
    openDialog: () => Promise<WorkspaceInfo | null>
    open: (path: string) => Promise<WorkspaceInfo | null>
    current: () => Promise<WorkspaceInfo | null>
    tree: () => Promise<FileTreeEntry | null>
  }
  files: {
    read: (path: string) => Promise<string>
    write: (path: string, content: string) => Promise<void>
    create: (path: string, content?: string) => Promise<void>
    rename: (from: string, to: string) => Promise<void>
    delete: (path: string) => Promise<void>
  }
  graph: {
    list: () => Promise<GraphNode[]>
    refsFor: (nodeId: string) => Promise<FileNodeRef[]>
    edges: () => Promise<GraphEdge[]>
    renameNode: (nodeId: string, newName: string) => Promise<void>
  }
  diagnostics: {
    forFile: (path: string) => Promise<Diagnostic[]>
    clearForFile: (path: string) => Promise<void>
  }
  ai: {
    runContinuityInspector: (path: string) => Promise<RunInspectorResult>
    runBookDesignAnalyzer: (path: string) => Promise<BookDesignResult>
    runBookLogicChecker: () => Promise<BookLogicResult>
    setApiKey: (provider: 'openai' | 'anthropic', key: string) => Promise<void>
    hasApiKey: (provider: 'openai' | 'anthropic') => Promise<boolean>
  }
  book: {
    outline: () => Promise<BookOutline | null>
  }
  snapshots: {
    list: (path?: string) => Promise<Snapshot[]>
    restore: (id: string) => Promise<void>
    create: (path: string, label?: string) => Promise<Snapshot>
  }
  settings: {
    get: () => Promise<AppSettings>
    update: (patch: Partial<AppSettings>) => Promise<AppSettings>
  }
  events: {
    onGraphChanged: (cb: () => void) => () => void
    onDiagnosticsChanged: (cb: (path: string) => void) => () => void
    onWorkspaceChanged: (cb: (ws: WorkspaceInfo | null) => void) => () => void
  }
}

declare global {
  interface Window {
    mythic: MythicApi
  }
}
