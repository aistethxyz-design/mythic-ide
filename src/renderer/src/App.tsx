import { useEffect, useRef, useState } from 'react'
import {
  FolderOpen,
  ScanSearch,
  History,
  Settings as SettingsIcon,
  Command as CmdIcon,
  BookOpen,
  Brain,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  PenLine
} from 'lucide-react'
import { BookEditor } from './editor/BookEditor'
import { TabBar } from './editor/TabBar'
import { LeftSidebar } from './workspace/LeftSidebar'
import { GraphPanel } from './graph/GraphPanel'
import { DiagnosticsPanel } from './diagnostics/DiagnosticsPanel'
import { DesignReportPanel } from './diagnostics/DesignReportPanel'
import { CommandPalette } from './palette/CommandPalette'
import { SettingsDialog } from './palette/SettingsDialog'
import { SnapshotsDialog } from './palette/SnapshotsDialog'
import { useMythicStore } from './state/store'
import { useFileOps } from './workspace/useFileOps'
import { basenameOf } from './utils/path'
import clsx from 'clsx'
import type { FileTreeEntry } from '@shared/types'

function findFirstMdFile(tree: FileTreeEntry | null): string | null {
  if (!tree) return null
  if (!tree.isDir) return tree.name.endsWith('.md') && tree.name !== 'README.md' ? tree.path : null
  for (const child of tree.children ?? []) {
    const found = findFirstMdFile(child)
    if (found) return found
  }
  return null
}

export function App(): JSX.Element {
  const workspace = useMythicStore((s) => s.workspace)
  const setWorkspace = useMythicStore((s) => s.setWorkspace)
  const activePath = useMythicStore((s) => s.activePath)
  const tabs = useMythicStore((s) => s.tabs)
  const setPaletteOpen = useMythicStore((s) => s.setPaletteOpen)
  const setSettingsOpen = useMythicStore((s) => s.setSettingsOpen)
  const setSnapshotsOpen = useMythicStore((s) => s.setSnapshotsOpen)
  const setSettings = useMythicStore((s) => s.setSettings)
  const settings = useMythicStore((s) => s.settings)
  const aiBusy = useMythicStore((s) => s.aiBusy)
  const setAiBusy = useMythicStore((s) => s.setAiBusy)
  const designReport = useMythicStore((s) => s.designReport)
  const setDesignReport = useMythicStore((s) => s.setDesignReport)
  const logicSummary = useMythicStore((s) => s.logicSummary)
  const setLogicSummary = useMythicStore((s) => s.setLogicSummary)
  const writingMode = useMythicStore((s) => s.writingMode)
  const leftPanelOpen = useMythicStore((s) => s.leftPanelOpen)
  const rightPanelOpen = useMythicStore((s) => s.rightPanelOpen)
  const toggleWritingMode = useMythicStore((s) => s.toggleWritingMode)
  const setLeftPanelOpen = useMythicStore((s) => s.setLeftPanelOpen)
  const setRightPanelOpen = useMythicStore((s) => s.setRightPanelOpen)
  const { refreshTree, newFile, openFile } = useFileOps()
  const [rightTab, setRightTab] = useState<'graph' | 'design'>('graph')

  const autosaveTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map())

  useEffect(() => {
    void (async () => {
      const s = await window.mythic.settings.get()
      setSettings(s)
      const ws = await window.mythic.workspace.current()
      if (ws) {
        setWorkspace(ws)
        await refreshTree()
        // Auto-open first chapter when biography workspace loads.
        const tree = await window.mythic.workspace.tree()
        const firstChapter = findFirstMdFile(tree)
        if (firstChapter) await openFile(firstChapter)
      }
    })()
    const offWs = window.mythic.events.onWorkspaceChanged(async (ws) => {
      setWorkspace(ws)
      if (ws) await refreshTree()
    })
    const offDiag = window.mythic.events.onDiagnosticsChanged(async (path) => {
      const list = await window.mythic.diagnostics.forFile(path)
      useMythicStore.getState().setDiagnostics(path, list)
    })
    return () => {
      offWs()
      offDiag()
    }
  }, [setSettings, setWorkspace, refreshTree, openFile])

  useEffect(() => {
    const unsub = useMythicStore.subscribe((state, prev) => {
      if (state.tabs === prev.tabs) return
      const intervalMs = state.settings?.autosaveMs ?? 600
      for (const tab of state.tabs) {
        const prior = prev.tabs.find((t) => t.path === tab.path)
        if (!prior || tab.content === prior.content || !tab.dirty) continue
        const existing = autosaveTimers.current.get(tab.path)
        if (existing) clearTimeout(existing)
        const path = tab.path
        const t = setTimeout(async () => {
          const latest = useMythicStore.getState().tabs.find((x) => x.path === path)
          if (!latest?.dirty) return
          await window.mythic.files.write(path, latest.content)
          useMythicStore.getState().markSaved(path)
        }, intervalMs)
        autosaveTimers.current.set(tab.path, t)
      }
    })
    return unsub
  }, [])

  useEffect(() => {
    function handler(e: KeyboardEvent): void {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'm') {
        e.preventDefault()
        toggleWritingMode()
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [toggleWritingMode])

  useEffect(() => {
    function handler(e: KeyboardEvent): void {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        const state = useMythicStore.getState()
        const path = state.activePath
        const tab = state.tabs.find((t) => t.path === path)
        if (!path || !tab) return
        void (async () => {
          await window.mythic.snapshots.create(path, 'manual-save')
          await window.mythic.files.write(path, tab.content)
          useMythicStore.getState().markSaved(path)
        })()
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  async function runContinuity(path: string): Promise<void> {
    setAiBusy(true)
    try {
      const r = await window.mythic.ai.runContinuityInspector(path)
      useMythicStore.getState().setDiagnostics(path, r.diagnostics)
    } finally {
      setAiBusy(false)
    }
  }

  async function runDesign(path: string): Promise<void> {
    setAiBusy(true)
    try {
      const r = await window.mythic.ai.runBookDesignAnalyzer(path)
      setDesignReport(r.report)
      useMythicStore.getState().setDiagnostics(path, r.diagnostics)
      setRightTab('design')
    } finally {
      setAiBusy(false)
    }
  }

  async function runLogic(): Promise<void> {
    setAiBusy(true)
    try {
      const r = await window.mythic.ai.runBookLogicChecker()
      setLogicSummary(r.summary)
      for (const tab of useMythicStore.getState().tabs) {
        const diags = await window.mythic.diagnostics.forFile(tab.path)
        useMythicStore.getState().setDiagnostics(tab.path, diags)
      }
    } finally {
      setAiBusy(false)
    }
  }

  async function openWorkspace(): Promise<void> {
    const ws = await window.mythic.workspace.openDialog()
    if (ws) {
      setWorkspace(ws)
      await refreshTree()
    }
  }

  const activeTab = tabs.find((t) => t.path === activePath)

  return (
    <div className="flex h-full w-full flex-col bg-bg text-fg">
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-border-subtle bg-bg-panel px-3 text-xs">
        <div className="flex items-center gap-2 text-fg-muted">
          <BookOpen size={13} className="text-accent" />
          <span className="font-semibold text-fg">Mythic IDE</span>
          <span className="text-fg-subtle">· Book Editor</span>
          {workspace && (
            <>
              <span className="text-fg-subtle">/</span>
              <span>{workspace.name}</span>
            </>
          )}
        </div>
        <div className="flex items-center gap-1">
          <ToolbarBtn
            icon={PenLine}
            label={writingMode ? 'Exit writing' : 'Writing room'}
            shortcut="Ctrl+Shift+M"
            onClick={() => toggleWritingMode()}
            title="Hide sidebars and enlarge the book (Ctrl+Shift+M)"
          />
          <ToolbarBtn icon={CmdIcon} label="Commands" shortcut="Ctrl+P" onClick={() => setPaletteOpen(true)} />
          <ToolbarBtn
            icon={Brain}
            label={aiBusy ? 'Checking...' : 'Logic'}
            onClick={() => void runLogic()}
            disabled={!workspace || aiBusy}
            title="Book Logic Checker (whole manuscript)"
          />
          <ToolbarBtn
            icon={Palette}
            label="Design"
            onClick={() => activePath && void runDesign(activePath)}
            disabled={!activePath || aiBusy}
            title="Book Design Analyzer"
          />
          <ToolbarBtn
            icon={ScanSearch}
            label="Continuity"
            onClick={() => activePath && void runContinuity(activePath)}
            disabled={!activePath || aiBusy}
            title="Continuity Inspector"
          />
          <button
            className="rounded p-1 text-fg-muted hover:bg-bg-hover hover:text-fg disabled:opacity-40"
            onClick={() => setSnapshotsOpen(true)}
            disabled={!activePath}
            title="Snapshots"
          >
            <History size={12} />
          </button>
          <button
            className="rounded p-1 text-fg-muted hover:bg-bg-hover hover:text-fg"
            onClick={() => setSettingsOpen(true)}
            title="Settings"
          >
            <SettingsIcon size={12} />
          </button>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {leftPanelOpen ? (
          <aside className="relative flex w-64 shrink-0 flex-col border-r border-border-subtle bg-bg-panel">
            <button
              type="button"
              className="absolute right-1 top-1 z-10 rounded p-1 text-fg-muted hover:bg-bg-hover hover:text-fg"
              onClick={() => setLeftPanelOpen(false)}
              title="Hide outline panel"
            >
              <PanelLeftClose size={14} />
            </button>
            <LeftSidebar />
          </aside>
        ) : (
          <button
            type="button"
            className="flex w-7 shrink-0 items-start justify-center border-r border-border-subtle bg-bg-panel pt-2 text-fg-muted hover:bg-bg-hover hover:text-fg"
            onClick={() => setLeftPanelOpen(true)}
            title="Show outline panel"
          >
            <PanelLeftOpen size={14} />
          </button>
        )}

        <main className={clsx('flex min-w-0 flex-1 flex-col', writingMode && 'writing-mode-main')}>
          {!writingMode && <TabBar />}
          <div className={clsx('relative min-h-0 flex-1', writingMode && 'writing-mode-editor')}>
            {activeTab ? (
              <BookEditor key={activeTab.path} path={activeTab.path} value={activeTab.content} />
            ) : workspace ? (
              <EmptyState onNew={() => void newFile()} />
            ) : (
              <WelcomeState onOpen={openWorkspace} />
            )}
          </div>
        </main>

        {rightPanelOpen ? (
          <aside className="relative flex w-72 shrink-0 flex-col border-l border-border-subtle bg-bg-panel">
            <button
              type="button"
              className="absolute left-1 top-1 z-10 rounded p-1 text-fg-muted hover:bg-bg-hover hover:text-fg"
              onClick={() => setRightPanelOpen(false)}
              title="Hide story graph panel"
            >
              <PanelRightClose size={14} />
            </button>
            <div className="flex border-b border-border-subtle">
              <button
                className={clsx(
                  'flex-1 py-1.5 text-[10px] font-semibold uppercase tracking-wider',
                  rightTab === 'graph' ? 'border-b-2 border-accent text-fg' : 'text-fg-muted'
                )}
                onClick={() => setRightTab('graph')}
              >
                Story Graph
              </button>
              <button
                className={clsx(
                  'flex-1 py-1.5 text-[10px] font-semibold uppercase tracking-wider',
                  rightTab === 'design' ? 'border-b-2 border-accent text-fg' : 'text-fg-muted'
                )}
                onClick={() => setRightTab('design')}
              >
                Design
              </button>
            </div>
            <div className="flex-1 overflow-hidden">
              {rightTab === 'graph' ? <GraphPanel /> : <DesignReportPanel report={designReport} />}
            </div>
            <div className="h-56 border-t border-border-subtle">
              <DiagnosticsPanel />
            </div>
          </aside>
        ) : (
          <button
            type="button"
            className="flex w-7 shrink-0 items-start justify-center border-l border-border-subtle bg-bg-panel pt-2 text-fg-muted hover:bg-bg-hover hover:text-fg"
            onClick={() => setRightPanelOpen(true)}
            title="Show story graph panel"
          >
            <PanelRightOpen size={14} />
          </button>
        )}
      </div>

      <div className="flex h-6 shrink-0 items-center justify-between border-t border-border-subtle bg-bg-panel px-3 text-[10px] text-fg-muted">
        <div className="flex min-w-0 flex-1 items-center gap-3 truncate">
          <span>{workspace?.name ?? 'No workspace'}</span>
          {activeTab && (
            <span>
              {basenameOf(activeTab.path)}
              {activeTab.dirty ? ' [modified]' : ''}
            </span>
          )}
          {logicSummary && <span className="truncate text-warning">{logicSummary}</span>}
        </div>
        <span>Mythic IDE v0.2 · Book Mode</span>
      </div>

      <CommandPalette />
      <SettingsDialog />
      <SnapshotsDialog />
    </div>
  )
}

function ToolbarBtn({
  icon: Icon,
  label,
  shortcut,
  onClick,
  disabled,
  title
}: {
  icon: typeof CmdIcon
  label: string
  shortcut?: string
  onClick: () => void
  disabled?: boolean
  title?: string
}): JSX.Element {
  return (
    <button
      className="flex items-center gap-1 rounded px-2 py-1 text-fg-muted hover:bg-bg-hover hover:text-fg disabled:opacity-40"
      onClick={onClick}
      disabled={disabled}
      title={title ?? label}
    >
      <Icon size={12} />
      <span className="hidden sm:inline">{label}</span>
      {shortcut && (
        <span className="ml-1 hidden rounded bg-bg-subtle px-1 py-0.5 text-[10px] text-fg-subtle md:inline">
          {shortcut}
        </span>
      )}
    </button>
  )
}

function WelcomeState({ onOpen }: { onOpen: () => void }): JSX.Element {
  return (
    <div className="flex h-full items-center justify-center bg-bg">
      <div className="max-w-md text-center">
        <div className="mb-4 text-4xl font-bold tracking-tight text-fg">Mythic IDE</div>
        <div className="mb-6 text-sm text-fg-muted">
          Write like Google Docs. Read like a printed book.
        </div>
        <button
          onClick={onOpen}
          className="inline-flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-hover"
        >
          <FolderOpen size={14} />
          Open demo workspace
        </button>
        <p className="mt-4 text-[11px] text-fg-subtle">
          Try <code className="rounded bg-bg-subtle px-1">demo-workspace</code> in this project folder.
        </p>
      </div>
    </div>
  )
}

function EmptyState({ onNew }: { onNew: () => void }): JSX.Element {
  return (
    <div className="flex h-full items-center justify-center bg-bg text-center">
      <div>
        <div className="mb-2 text-sm text-fg-muted">No chapter open.</div>
        <button
          onClick={onNew}
          className="rounded-md border border-border bg-bg-subtle px-3 py-1.5 text-xs text-fg hover:bg-bg-hover"
        >
          New chapter
        </button>
      </div>
    </div>
  )
}
