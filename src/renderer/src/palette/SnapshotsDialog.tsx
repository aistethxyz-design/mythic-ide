import { useEffect, useState } from 'react'
import { X, RotateCcw, Clock } from 'lucide-react'
import { useMythicStore } from '../state/store'
import { useFileOps } from '../workspace/useFileOps'
import type { Snapshot } from '@shared/types'
import { basenameOf } from '../utils/path'

export function SnapshotsDialog(): JSX.Element | null {
  const open = useMythicStore((s) => s.snapshotsOpen)
  const setOpen = useMythicStore((s) => s.setSnapshotsOpen)
  const activePath = useMythicStore((s) => s.activePath)
  const [snaps, setSnaps] = useState<Snapshot[]>([])
  const { openFile } = useFileOps()

  useEffect(() => {
    if (!open || !activePath) return
    void window.mythic.snapshots.list(activePath).then(setSnaps)
  }, [open, activePath])

  if (!open) return null

  async function restore(s: Snapshot): Promise<void> {
    await window.mythic.snapshots.restore(s.id)
    await openFile(s.filePath)
    setOpen(false)
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-[640px] max-w-[90vw] overflow-hidden rounded-lg border border-border bg-bg-subtle shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-border-subtle px-4 py-3">
          <h2 className="text-sm font-semibold text-fg">
            Snapshots {activePath ? <span className="text-fg-muted">- {basenameOf(activePath)}</span> : null}
          </h2>
          <button
            className="rounded p-1 text-fg-muted hover:bg-bg-hover hover:text-fg"
            onClick={() => setOpen(false)}
          >
            <X size={14} />
          </button>
        </div>
        <div className="max-h-[60vh] overflow-y-auto">
          {snaps.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-fg-subtle">
              No snapshots yet for this file.
            </div>
          ) : (
            snaps.map((s) => (
              <div
                key={s.id}
                className="flex items-start justify-between gap-3 border-b border-border-subtle px-4 py-3 last:border-0 hover:bg-bg-hover"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-xs text-fg">
                    <Clock size={12} className="text-fg-muted" />
                    {new Date(s.createdAt).toLocaleString()}
                    {s.label ? (
                      <span className="rounded bg-bg-hover px-1.5 py-0.5 text-[10px] text-fg-muted">
                        {s.label}
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-1 truncate font-mono text-[11px] text-fg-muted">
                    {s.contentPreview.split('\n')[0]}
                  </div>
                </div>
                <button
                  className="flex items-center gap-1 rounded border border-border bg-bg px-2 py-1 text-[11px] text-fg hover:bg-bg-hover"
                  onClick={() => void restore(s)}
                >
                  <RotateCcw size={11} />
                  Restore
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
