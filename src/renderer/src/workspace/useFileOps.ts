import { useCallback } from 'react'
import { useMythicStore } from '../state/store'
import { joinPath } from '../utils/path'

export function useFileOps(): {
  openFile: (path: string) => Promise<void>
  newFile: (preferredName?: string) => Promise<void>
  refreshTree: () => Promise<void>
} {
  const openTab = useMythicStore((s) => s.openTab)
  const setTree = useMythicStore((s) => s.setTree)
  const workspace = useMythicStore((s) => s.workspace)

  const refreshTree = useCallback(async () => {
    const t = await window.mythic.workspace.tree()
    setTree(t)
  }, [setTree])

  const openFile = useCallback(
    async (path: string) => {
      const content = await window.mythic.files.read(path)
      openTab(path, content)
      const diags = await window.mythic.diagnostics.forFile(path)
      useMythicStore.getState().setDiagnostics(path, diags)
    },
    [openTab]
  )

  const newFile = useCallback(
    async (preferredName?: string) => {
      if (!workspace) return
      const name = preferredName ?? `untitled-${Date.now()}.md`
      const path = joinPath(workspace.root.replace(/\\/g, '/'), name)
      await window.mythic.files.create(path, '::scene{id=new-scene}\n\n# New Chapter\n\nBegin your story here.\n')
      await refreshTree()
      await openFile(path)
    },
    [workspace, openFile, refreshTree]
  )

  return { openFile, newFile, refreshTree }
}
