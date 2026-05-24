import { useEffect, useState } from 'react'
import { BookOpen, ChevronDown, ChevronRight, FileText } from 'lucide-react'
import type { BookOutline } from '@shared/types'
import { useMythicStore } from '../state/store'
import { useFileOps } from '../workspace/useFileOps'
import clsx from 'clsx'

export function ChapterTreePanel(): JSX.Element {
  const workspace = useMythicStore((s) => s.workspace)
  const activePath = useMythicStore((s) => s.activePath)
  const [outline, setOutline] = useState<BookOutline | null>(null)
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const { openFile } = useFileOps()

  async function refresh(): Promise<void> {
    const o = await window.mythic.book.outline()
    setOutline(o)
    if (o) {
      const exp: Record<string, boolean> = {}
      for (const ch of o.chapters) exp[ch.id] = true
      setExpanded(exp)
    }
  }

  useEffect(() => {
    void refresh()
    const off = window.mythic.events.onGraphChanged(() => void refresh())
    const offWs = window.mythic.events.onWorkspaceChanged(() => void refresh())
    return () => {
      off()
      offWs()
    }
  }, [workspace?.root])

  if (!workspace) {
    return (
      <div className="px-3 py-2 text-xs text-fg-subtle">Open a workspace to see book outline.</div>
    )
  }

  if (!outline || outline.chapters.length === 0) {
    return (
      <div className="px-3 py-2 text-xs text-fg-subtle">No chapters yet. Add .md files to the workspace.</div>
    )
  }

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-border-subtle px-3 py-2">
        <div className="flex items-center gap-1.5">
          <BookOpen size={12} className="text-accent" />
          <h2 className="text-[10px] font-semibold uppercase tracking-wider text-fg-muted">
            Book Outline
          </h2>
        </div>
        <div className="mt-1 text-[10px] text-fg-subtle">
          {outline.title} · {outline.chapters.length} ch · {outline.totalWords.toLocaleString()} words
        </div>
      </div>

      <div className="flex-1 overflow-y-auto py-2">
        {/* Root book node */}
        <div className="px-3 pb-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-fg">
            <BookOpen size={13} className="text-accent" />
            {outline.title}
          </div>
        </div>

        {/* Tree connector rail */}
        <div className="relative ml-4 border-l border-border-subtle pl-3">
          {outline.chapters.map((ch, idx) => {
            const isOpen = expanded[ch.id] !== false
            const isActive = activePath === ch.filePath
            const isLast = idx === outline.chapters.length - 1
            return (
              <div key={ch.id} className={clsx('relative pb-2', !isLast && 'mb-0.5')}>
                {/* horizontal connector */}
                <div className="absolute -left-3 top-3 h-px w-3 bg-border-subtle" />

                <div
                  className={clsx(
                    'flex cursor-pointer items-start gap-1 rounded px-2 py-1.5 text-xs',
                    isActive ? 'bg-bg-hover text-fg' : 'text-fg-muted hover:bg-bg-hover hover:text-fg'
                  )}
                  onClick={() => void openFile(ch.filePath)}
                >
                  <button
                    className="mt-0.5 shrink-0"
                    onClick={(e) => {
                      e.stopPropagation()
                      setExpanded((x) => ({ ...x, [ch.id]: !isOpen }))
                    }}
                  >
                    {isOpen ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="rounded bg-accent/20 px-1 py-0.5 text-[9px] font-bold text-accent">
                        {ch.order}
                      </span>
                      <span className="truncate font-medium">{ch.title}</span>
                    </div>
                    <div className="mt-0.5 text-[10px] text-fg-subtle">
                      {ch.wordCount.toLocaleString()} words · {ch.scenes.length} scene(s)
                    </div>
                  </div>
                </div>

                {isOpen && ch.scenes.length > 0 && (
                  <div className="relative ml-5 mt-1 border-l border-border-subtle pl-3">
                    {ch.scenes.map((sc, si) => (
                      <div
                        key={`${ch.id}-${sc.id}-${si}`}
                        className="relative flex cursor-pointer items-center gap-1.5 rounded px-2 py-1 text-[11px] text-fg-muted hover:bg-bg-hover hover:text-fg"
                        onClick={() => {
                          void openFile(ch.filePath)
                          window.dispatchEvent(
                            new CustomEvent('mythic:reveal', {
                              detail: { path: ch.filePath, line: sc.line, col: 0 }
                            })
                          )
                        }}
                      >
                        <div className="absolute -left-3 top-1/2 h-px w-3 bg-border-subtle" />
                        <FileText size={10} className="shrink-0 opacity-60" />
                        <span className="truncate capitalize">{sc.label}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
