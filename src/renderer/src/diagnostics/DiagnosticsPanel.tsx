import { AlertTriangle, AlertCircle, Info, Lightbulb } from 'lucide-react'
import { useMythicStore } from '../state/store'
import { basenameOf } from '../utils/path'
import type { Diagnostic } from '@shared/types'

const EMPTY_DIAGS: Diagnostic[] = []

function iconFor(sev: Diagnostic['severity']): JSX.Element {
  switch (sev) {
    case 'error':
      return <AlertCircle size={12} className="text-danger" />
    case 'warning':
      return <AlertTriangle size={12} className="text-warning" />
    case 'info':
      return <Info size={12} className="text-[#79c0ff]" />
    case 'hint':
      return <Lightbulb size={12} className="text-fg-muted" />
  }
}

export function DiagnosticsPanel(): JSX.Element {
  const activePath = useMythicStore((s) => s.activePath)
  const diagnostics = useMythicStore((s) =>
    activePath ? s.diagnostics[activePath] ?? EMPTY_DIAGS : EMPTY_DIAGS
  )

  function reveal(d: Diagnostic): void {
    if (!activePath) return
    window.dispatchEvent(
      new CustomEvent('mythic:reveal', {
        detail: { path: activePath, line: d.line, col: d.col }
      })
    )
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-border-subtle px-3 py-1.5">
        <h2 className="text-[10px] font-semibold uppercase tracking-wider text-fg-muted">
          Problems
        </h2>
        <span className="text-[10px] text-fg-subtle">{diagnostics.length}</span>
      </div>
      <div className="flex-1 overflow-y-auto py-1">
        {diagnostics.length === 0 ? (
          <div className="px-3 py-2 text-xs text-fg-subtle">No issues detected.</div>
        ) : (
          diagnostics.map((d) => (
            <div
              key={d.id}
              onClick={() => reveal(d)}
              className="flex cursor-pointer items-start gap-2 px-3 py-1.5 text-xs hover:bg-bg-hover"
            >
              <span className="mt-0.5">{iconFor(d.severity)}</span>
              <div className="min-w-0 flex-1">
                <div className="text-fg">{d.message}</div>
                <div className="text-[10px] text-fg-subtle">
                  {basenameOf(d.filePath)}:{d.line + 1} - {d.source}
                </div>
                {d.fixSuggestion ? (
                  <div className="mt-0.5 text-[10px] italic text-fg-muted">
                    -&gt; {d.fixSuggestion}
                  </div>
                ) : null}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
