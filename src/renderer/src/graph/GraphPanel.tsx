import { useEffect, useState } from 'react'
import {
  Users,
  MapPin,
  Sparkles,
  Package,
  Clapperboard,
  BookOpen,
  Pencil
} from 'lucide-react'
import type { GraphNode, NodeType } from '@shared/types'
import { useMythicStore } from '../state/store'
import { useFileOps } from '../workspace/useFileOps'

const TYPE_ORDER: NodeType[] = ['character', 'theme', 'location', 'object', 'scene', 'chapter']

const TYPE_META: Record<
  NodeType,
  { label: string; icon: typeof Users; color: string }
> = {
  character: { label: 'Characters', icon: Users, color: 'text-[#c8a2ff]' },
  theme: { label: 'Themes', icon: Sparkles, color: 'text-[#f0b072]' },
  location: { label: 'Locations', icon: MapPin, color: 'text-[#79c0ff]' },
  object: { label: 'Objects', icon: Package, color: 'text-[#3fb950]' },
  scene: { label: 'Scenes', icon: Clapperboard, color: 'text-[#d29922]' },
  chapter: { label: 'Chapters', icon: BookOpen, color: 'text-fg-muted' }
}

export function GraphPanel(): JSX.Element {
  const nodes = useMythicStore((s) => s.graphNodes)
  const [openTypes, setOpenTypes] = useState<Record<NodeType, boolean>>({
    character: true,
    theme: true,
    location: true,
    object: true,
    scene: false,
    chapter: false
  })
  const [renaming, setRenaming] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const { openFile } = useFileOps()

  useEffect(() => {
    void (async () => {
      const list = await window.mythic.graph.list()
      useMythicStore.getState().setGraph(list)
    })()
    const off = window.mythic.events.onGraphChanged(async () => {
      const list = await window.mythic.graph.list()
      useMythicStore.getState().setGraph(list)
    })
    return off
  }, [])

  const grouped: Record<NodeType, GraphNode[]> = {
    character: [],
    theme: [],
    location: [],
    object: [],
    scene: [],
    chapter: []
  }
  for (const n of nodes) grouped[n.type].push(n)

  async function handleJump(node: GraphNode): Promise<void> {
    const refs = await window.mythic.graph.refsFor(node.id)
    if (refs.length === 0) return
    const first = refs[0]
    await openFile(first.filePath)
    // Reveal in editor: dispatch a small custom event the editor host listens to.
    window.dispatchEvent(
      new CustomEvent('mythic:reveal', { detail: { path: first.filePath, line: first.line, col: first.col } })
    )
  }

  async function commitRename(node: GraphNode): Promise<void> {
    const next = renameValue.trim()
    setRenaming(null)
    setRenameValue('')
    if (!next || next === node.name) return
    await window.mythic.graph.renameNode(node.id, next)
  }

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-border-subtle px-3 py-2">
        <h2 className="text-[10px] font-semibold uppercase tracking-wider text-fg-muted">
          Narrative Graph
        </h2>
      </div>
      <div className="flex-1 overflow-y-auto py-1">
        {TYPE_ORDER.map((type) => {
          const list = grouped[type]
          const meta = TYPE_META[type]
          const Icon = meta.icon
          const isOpen = openTypes[type]
          return (
            <div key={type}>
              <div
                onClick={() => setOpenTypes((o) => ({ ...o, [type]: !o[type] }))}
                className="flex cursor-pointer items-center justify-between px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-fg-muted hover:bg-bg-hover"
              >
                <span className="flex items-center gap-1.5">
                  <Icon size={12} className={meta.color} />
                  {meta.label}
                </span>
                <span className="text-fg-subtle">{list.length}</span>
              </div>
              {isOpen &&
                list.map((node) => (
                  <div
                    key={node.id}
                    className="group flex cursor-pointer items-center justify-between gap-2 px-3 py-1 pl-7 text-xs text-fg hover:bg-bg-hover"
                    onClick={() => handleJump(node)}
                  >
                    {renaming === node.id ? (
                      <input
                        autoFocus
                        className="w-full rounded bg-bg-subtle px-1 text-xs text-fg outline-none ring-1 ring-accent"
                        value={renameValue}
                        onChange={(e) => setRenameValue(e.target.value)}
                        onClick={(e) => e.stopPropagation()}
                        onBlur={() => commitRename(node)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitRename(node)
                          if (e.key === 'Escape') {
                            setRenaming(null)
                            setRenameValue('')
                          }
                        }}
                      />
                    ) : (
                      <>
                        <span className="truncate">{node.name}</span>
                        <button
                          className="opacity-0 transition group-hover:opacity-100"
                          onClick={(e) => {
                            e.stopPropagation()
                            setRenaming(node.id)
                            setRenameValue(node.name)
                          }}
                          title="Rename"
                        >
                          <Pencil size={11} className="text-fg-muted hover:text-fg" />
                        </button>
                      </>
                    )}
                  </div>
                ))}
            </div>
          )
        })}
      </div>
    </div>
  )
}
