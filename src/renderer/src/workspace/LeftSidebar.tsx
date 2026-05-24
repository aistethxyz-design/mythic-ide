import { useState } from 'react'
import clsx from 'clsx'
import { FileTree } from './FileTree'
import { ChapterTreePanel } from '../outline/ChapterTreePanel'

type LeftTab = 'outline' | 'files'

export function LeftSidebar(): JSX.Element {
  const [tab, setTab] = useState<LeftTab>('outline')

  return (
    <div className="flex h-full flex-col">
      <div className="flex border-b border-border-subtle">
        <button
          className={clsx(
            'flex-1 px-2 py-2 text-[10px] font-semibold uppercase tracking-wider',
            tab === 'outline'
              ? 'border-b-2 border-accent text-fg'
              : 'text-fg-muted hover:text-fg'
          )}
          onClick={() => setTab('outline')}
        >
          Outline
        </button>
        <button
          className={clsx(
            'flex-1 px-2 py-2 text-[10px] font-semibold uppercase tracking-wider',
            tab === 'files'
              ? 'border-b-2 border-accent text-fg'
              : 'text-fg-muted hover:text-fg'
          )}
          onClick={() => setTab('files')}
        >
          Files
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-hidden">
        {tab === 'outline' ? <ChapterTreePanel /> : <FileTree />}
      </div>
    </div>
  )
}
