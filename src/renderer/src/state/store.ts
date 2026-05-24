import { create } from 'zustand'
import type {
  AppSettings,
  DesignReport,
  Diagnostic,
  FileTreeEntry,
  GraphNode,
  WorkspaceInfo
} from '@shared/types'

export interface OpenTab {
  path: string
  dirty: boolean
  content: string
  savedContent: string
}

interface MythicState {
  workspace: WorkspaceInfo | null
  tree: FileTreeEntry | null
  tabs: OpenTab[]
  activePath: string | null
  graphNodes: GraphNode[]
  diagnostics: Record<string, Diagnostic[]>
  paletteOpen: boolean
  settingsOpen: boolean
  snapshotsOpen: boolean
  settings: AppSettings | null
  aiBusy: boolean
  designReport: DesignReport | null
  logicSummary: string | null
  writingMode: boolean
  leftPanelOpen: boolean
  rightPanelOpen: boolean
  setWorkspace: (ws: WorkspaceInfo | null) => void
  setTree: (t: FileTreeEntry | null) => void
  openTab: (path: string, content: string) => void
  closeTab: (path: string) => void
  setActive: (path: string | null) => void
  updateContent: (path: string, content: string) => void
  markSaved: (path: string) => void
  setGraph: (nodes: GraphNode[]) => void
  setDiagnostics: (path: string, diags: Diagnostic[]) => void
  setPaletteOpen: (open: boolean) => void
  setSettingsOpen: (open: boolean) => void
  setSnapshotsOpen: (open: boolean) => void
  setSettings: (s: AppSettings) => void
  setAiBusy: (busy: boolean) => void
  setDesignReport: (r: DesignReport | null) => void
  setLogicSummary: (s: string | null) => void
  setWritingMode: (on: boolean) => void
  setLeftPanelOpen: (open: boolean) => void
  setRightPanelOpen: (open: boolean) => void
  toggleWritingMode: () => void
}

export const useMythicStore = create<MythicState>((set) => ({
  workspace: null,
  tree: null,
  tabs: [],
  activePath: null,
  graphNodes: [],
  diagnostics: {},
  paletteOpen: false,
  settingsOpen: false,
  snapshotsOpen: false,
  settings: null,
  aiBusy: false,
  designReport: null,
  logicSummary: null,
  writingMode: false,
  leftPanelOpen: true,
  rightPanelOpen: true,
  setWorkspace: (workspace) => set({ workspace }),
  setTree: (tree) => set({ tree }),
  openTab: (path, content) =>
    set((s) => {
      if (s.tabs.find((t) => t.path === path)) {
        return { activePath: path }
      }
      return {
        tabs: [...s.tabs, { path, content, savedContent: content, dirty: false }],
        activePath: path
      }
    }),
  closeTab: (path) =>
    set((s) => {
      const tabs = s.tabs.filter((t) => t.path !== path)
      const activePath =
        s.activePath === path ? (tabs[tabs.length - 1]?.path ?? null) : s.activePath
      return { tabs, activePath }
    }),
  setActive: (activePath) => set({ activePath }),
  updateContent: (path, content) =>
    set((s) => ({
      tabs: s.tabs.map((t) =>
        t.path === path ? { ...t, content, dirty: content !== t.savedContent } : t
      )
    })),
  markSaved: (path) =>
    set((s) => ({
      tabs: s.tabs.map((t) =>
        t.path === path ? { ...t, savedContent: t.content, dirty: false } : t
      )
    })),
  setGraph: (graphNodes) => set({ graphNodes }),
  setDiagnostics: (path, diags) =>
    set((s) => ({ diagnostics: { ...s.diagnostics, [path]: diags } })),
  setPaletteOpen: (paletteOpen) => set({ paletteOpen }),
  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
  setSnapshotsOpen: (snapshotsOpen) => set({ snapshotsOpen }),
  setSettings: (settings) => set({ settings }),
  setAiBusy: (aiBusy) => set({ aiBusy }),
  setDesignReport: (designReport) => set({ designReport }),
  setLogicSummary: (logicSummary) => set({ logicSummary }),
  setWritingMode: (writingMode) => set({ writingMode }),
  setLeftPanelOpen: (leftPanelOpen) => set({ leftPanelOpen }),
  setRightPanelOpen: (rightPanelOpen) => set({ rightPanelOpen }),
  toggleWritingMode: () =>
    set((s) => {
      const next = !s.writingMode
      return {
        writingMode: next,
        leftPanelOpen: next ? false : true,
        rightPanelOpen: next ? false : true
      }
    })
}))
