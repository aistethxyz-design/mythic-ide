import { X } from 'lucide-react'
import { useMythicStore } from '../state/store'
import { basenameOf } from '../utils/path'
import clsx from 'clsx'

export function TabBar(): JSX.Element {
  const tabs = useMythicStore((s) => s.tabs)
  const activePath = useMythicStore((s) => s.activePath)
  const setActive = useMythicStore((s) => s.setActive)
  const closeTab = useMythicStore((s) => s.closeTab)

  if (tabs.length === 0) return <div className="h-9 border-b border-border-subtle bg-bg-panel" />

  return (
    <div className="flex h-9 items-center overflow-x-auto border-b border-border-subtle bg-bg-panel">
      {tabs.map((t) => {
        const active = t.path === activePath
        return (
          <div
            key={t.path}
            onClick={() => setActive(t.path)}
            className={clsx(
              'group flex h-full cursor-pointer items-center gap-2 border-r border-border-subtle px-3 text-xs',
              active
                ? 'bg-bg text-fg'
                : 'bg-bg-panel text-fg-muted hover:bg-bg-hover hover:text-fg'
            )}
          >
            <span className="max-w-[200px] truncate">
              {basenameOf(t.path)}
              {t.dirty ? <span className="ml-1 text-accent">*</span> : null}
            </span>
            <button
              className="rounded p-0.5 text-fg-subtle opacity-0 transition hover:bg-bg-hover hover:text-fg group-hover:opacity-100"
              onClick={(e) => {
                e.stopPropagation()
                closeTab(t.path)
              }}
              aria-label="Close tab"
            >
              <X size={12} />
            </button>
          </div>
        )
      })}
    </div>
  )
}
