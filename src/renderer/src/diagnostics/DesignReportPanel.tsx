import type { DesignReport } from '@shared/types'

interface Props {
  report: DesignReport | null
}

export function DesignReportPanel({ report }: Props): JSX.Element {
  if (!report) {
    return (
      <div className="px-3 py-2 text-xs text-fg-subtle">
        Run Book Design Analyzer to see typography and structure notes.
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto px-3 py-2 text-xs">
      <Section title="Typography" items={report.typography} />
      <Section title="Structure" items={report.structure} />
      <Section title="Pacing" items={report.pacing} />
      <Section title="Recommendations" items={report.recommendations} />
    </div>
  )
}

function Section({ title, items }: { title: string; items: string[] }): JSX.Element | null {
  if (items.length === 0) return null
  return (
    <div className="mb-3">
      <h3 className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-fg-muted">
        {title}
      </h3>
      <ul className="space-y-1 text-fg-muted">
        {items.map((item, i) => (
          <li key={i} className="leading-relaxed">
            {item}
          </li>
        ))}
      </ul>
    </div>
  )
}
