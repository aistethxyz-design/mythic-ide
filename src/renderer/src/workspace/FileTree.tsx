import { ChevronDown, ChevronRight, File, FolderOpen, FolderClosed, Plus } from 'lucide-react'
import { useState } from 'react'
import type { FileTreeEntry } from '@shared/types'
import { useMythicStore } from '../state/store'
import { useFileOps } from './useFileOps'
import clsx from 'clsx'

interface NodeProps {
  node: FileTreeEntry
  depth: number
}

function TreeNode({ node, depth }: NodeProps): JSX.Element {
  const [open, setOpen] = useState(depth === 0)
  const activePath = useMythicStore((s) => s.activePath)
  const { openFile } = useFileOps()

  if (!node.isDir) {
    const active = activePath === node.path
    return (
      <div
        onClick={() => openFile(node.path)}
        className={clsx(
          'flex cursor-pointer items-center gap-1.5 truncate rounded px-2 py-1 text-xs',
          active ? 'bg-bg-hover text-fg' : 'text-fg-muted hover:bg-bg-hover hover:text-fg'
        )}
        style={{ paddingLeft: depth * 12 + 8 }}
      >
        <File size={12} className="shrink-0 opacity-60" />
        <span className="truncate">{node.name}</span>
      </div>
    )
  }

  return (
    <div>
      <div
        onClick={() => setOpen(!open)}
        className="flex cursor-pointer items-center gap-1 rounded px-2 py-1 text-xs text-fg-muted hover:bg-bg-hover hover:text-fg"
        style={{ paddingLeft: depth * 12 + 4 }}
      >
        {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        {open ? (
          <FolderOpen size={12} className="text-accent/80" />
        ) : (
          <FolderClosed size={12} className="text-accent/80" />
        )}
        <span className="truncate">{node.name}</span>
      </div>
      {open && node.children?.map((c) => <TreeNode key={c.path} node={c} depth={depth + 1} />)}
    </div>
  )
}

export function FileTree(): JSX.Element {
  const tree = useMythicStore((s) => s.tree)
  const { newFile } = useFileOps()

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-border-subtle px-3 py-2">
        <h2 className="text-[10px] font-semibold uppercase tracking-wider text-fg-muted">
          Explorer
        </h2>
        <button
          className="rounded p-1 text-fg-muted hover:bg-bg-hover hover:text-fg"
          onClick={() => newFile()}
          title="New file"
        >
          <Plus size={12} />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto py-1">
        {tree ? (
          <TreeNode node={tree} depth={0} />
        ) : (
          <div className="px-3 py-2 text-xs text-fg-subtle">No workspace open.</div>
        )}
      </div>
    </div>
  )
}
