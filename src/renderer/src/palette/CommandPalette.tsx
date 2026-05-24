import { Command } from 'cmdk'
import {
  FolderOpen,
  FilePlus,
  Save,
  ScanSearch,
  Settings,
  History,
  Brain,
  Palette
} from 'lucide-react'
import { useEffect } from 'react'
import { useMythicStore } from '../state/store'
import { useFileOps } from '../workspace/useFileOps'

export function CommandPalette(): JSX.Element | null {
  const open = useMythicStore((s) => s.paletteOpen)
  const setOpen = useMythicStore((s) => s.setPaletteOpen)
  const activePath = useMythicStore((s) => s.activePath)
  const tabs = useMythicStore((s) => s.tabs)
  const setSettingsOpen = useMythicStore((s) => s.setSettingsOpen)
  const setSnapshotsOpen = useMythicStore((s) => s.setSnapshotsOpen)
  const setAiBusy = useMythicStore((s) => s.setAiBusy)
  const setDesignReport = useMythicStore((s) => s.setDesignReport)
  const setLogicSummary = useMythicStore((s) => s.setLogicSummary)
  const { newFile, openFile, refreshTree } = useFileOps()

  useEffect(() => {
    const handler = (e: KeyboardEvent): void => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'p') {
        e.preventDefault()
        setOpen(!open)
      }
      if (e.key === 'Escape' && open) setOpen(false)
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [open, setOpen])

  if (!open) return null

  async function runOpen(): Promise<void> {
    const ws = await window.mythic.workspace.openDialog()
    if (ws) {
      useMythicStore.getState().setWorkspace(ws)
      await refreshTree()
    }
    setOpen(false)
  }

  async function runSave(): Promise<void> {
    if (!activePath) return setOpen(false)
    const tab = tabs.find((t) => t.path === activePath)
    if (!tab) return setOpen(false)
    await window.mythic.snapshots.create(activePath, 'manual-save')
    await window.mythic.files.write(activePath, tab.content)
    useMythicStore.getState().markSaved(activePath)
    setOpen(false)
  }

  async function runInspector(): Promise<void> {
    if (!activePath) return setOpen(false)
    setOpen(false)
    setAiBusy(true)
    try {
      const r = await window.mythic.ai.runContinuityInspector(activePath)
      useMythicStore.getState().setDiagnostics(activePath, r.diagnostics)
    } finally {
      setAiBusy(false)
    }
  }

  async function runDesign(): Promise<void> {
    if (!activePath) return setOpen(false)
    setOpen(false)
    setAiBusy(true)
    try {
      const r = await window.mythic.ai.runBookDesignAnalyzer(activePath)
      setDesignReport(r.report)
      useMythicStore.getState().setDiagnostics(activePath, r.diagnostics)
    } finally {
      setAiBusy(false)
    }
  }

  async function runLogic(): Promise<void> {
    setOpen(false)
    setAiBusy(true)
    try {
      const r = await window.mythic.ai.runBookLogicChecker()
      setLogicSummary(r.summary)
      for (const t of tabs) {
        const diags = await window.mythic.diagnostics.forFile(t.path)
        useMythicStore.getState().setDiagnostics(t.path, diags)
      }
    } finally {
      setAiBusy(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 pt-[15vh]"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-[640px] max-w-[90vw] overflow-hidden rounded-lg border border-border bg-bg-subtle shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <Command label="Command palette" loop>
          <div className="border-b border-border-subtle px-4 py-3">
            <Command.Input
              placeholder="Type a command..."
              autoFocus
              className="text-fg placeholder:text-fg-subtle"
            />
          </div>
          <Command.List className="max-h-[400px] overflow-y-auto p-2">
            <Command.Empty className="px-3 py-6 text-center text-xs text-fg-subtle">
              No matching commands.
            </Command.Empty>

            <Command.Group heading="File">
              <Command.Item onSelect={() => void runOpen()}>
                <FolderOpen size={14} className="text-fg-muted" />
                <span>Open Workspace...</span>
              </Command.Item>
              <Command.Item onSelect={() => void newFile().then(() => setOpen(false))}>
                <FilePlus size={14} className="text-fg-muted" />
                <span>New File</span>
              </Command.Item>
              <Command.Item onSelect={() => void runSave()} disabled={!activePath}>
                <Save size={14} className="text-fg-muted" />
                <span>Save Current File</span>
                <span className="ml-auto text-[10px] text-fg-subtle">Ctrl+S</span>
              </Command.Item>
            </Command.Group>

            <Command.Group heading="AI Agents">
              <Command.Item onSelect={() => void runLogic()} disabled={!tabs.length}>
                <Brain size={14} className="text-accent" />
                <span>Book Logic Checker (whole book)</span>
              </Command.Item>
              <Command.Item onSelect={() => void runDesign()} disabled={!activePath}>
                <Palette size={14} className="text-accent" />
                <span>Book Design Analyzer</span>
              </Command.Item>
              <Command.Item onSelect={() => void runInspector()} disabled={!activePath}>
                <ScanSearch size={14} className="text-fg-muted" />
                <span>Continuity Inspector</span>
              </Command.Item>
              <Command.Item
                onSelect={() => {
                  setSnapshotsOpen(true)
                  setOpen(false)
                }}
                disabled={!activePath}
              >
                <History size={14} className="text-fg-muted" />
                <span>Browse Snapshots</span>
              </Command.Item>
              <Command.Item
                onSelect={() => {
                  setSettingsOpen(true)
                  setOpen(false)
                }}
              >
                <Settings size={14} className="text-fg-muted" />
                <span>Settings</span>
              </Command.Item>
            </Command.Group>

            {tabs.length > 0 && (
              <Command.Group heading="Open Tabs">
                {tabs.map((t) => (
                  <Command.Item
                    key={t.path}
                    onSelect={() => {
                      void openFile(t.path)
                      setOpen(false)
                    }}
                  >
                    <span className="truncate">{t.path}</span>
                  </Command.Item>
                ))}
              </Command.Group>
            )}
          </Command.List>
        </Command>
      </div>
    </div>
  )
}
