import { useEffect, useRef } from 'react'
import { ChevronDown, ChevronUp, X } from 'lucide-react'
import type { BookSearchHit } from './bookFind'

interface Props {
  open: boolean
  query: string
  hits: BookSearchHit[]
  activeIndex: number
  onQueryChange: (q: string) => void
  onSelectHit: (index: number) => void
  onNext: () => void
  onPrev: () => void
  onClose: () => void
}

function highlightSnippet(snippet: string, query: string): JSX.Element {
  if (!query.trim()) return <>{snippet}</>
  const lower = snippet.toLowerCase()
  const needle = query.trim().toLowerCase()
  const idx = lower.indexOf(needle)
  if (idx < 0) return <>{snippet}</>
  return (
    <>
      {snippet.slice(0, idx)}
      <em className="book-find-snippet-match">{snippet.slice(idx, idx + needle.length)}</em>
      {snippet.slice(idx + needle.length)}
    </>
  )
}

export function BookFindPanel({
  open,
  query,
  hits,
  activeIndex,
  onQueryChange,
  onSelectHit,
  onNext,
  onPrev,
  onClose
}: Props): JSX.Element | null {
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (open) requestAnimationFrame(() => inputRef.current?.select())
  }, [open])

  useEffect(() => {
    const list = listRef.current
    if (!list || activeIndex < 0) return
    const row = list.querySelector(`[data-hit-index="${activeIndex}"]`)
    row?.scrollIntoView({ block: 'nearest' })
  }, [activeIndex, hits.length])

  if (!open) return null

  const status =
    query.trim() === ''
      ? 'Search entire book'
      : hits.length === 0
        ? 'No matches'
        : `${activeIndex + 1} of ${hits.length}`

  return (
    <div className="book-find-panel" role="search">
      <div className="book-find-bar">
        <input
          ref={inputRef}
          type="search"
          className="book-find-input"
          placeholder="Find in book…"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              if (e.shiftKey) onPrev()
              else onNext()
            }
            if (e.key === 'Escape') {
              e.preventDefault()
              onClose()
            }
          }}
          aria-label="Find text"
        />
        <span className="book-find-status" aria-live="polite">
          {status}
        </span>
        <button type="button" className="book-find-btn" onClick={onPrev} title="Previous (Shift+Enter)">
          <ChevronUp size={16} />
        </button>
        <button type="button" className="book-find-btn" onClick={onNext} title="Next (Enter)">
          <ChevronDown size={16} />
        </button>
        <button type="button" className="book-find-btn" onClick={onClose} title="Close (Esc)">
          <X size={16} />
        </button>
      </div>

      {query.trim() !== '' && hits.length > 0 && (
        <div ref={listRef} className="book-find-results" role="listbox" aria-label="Search results">
          {hits.map((hit, i) => (
            <button
              key={hit.id}
              type="button"
              role="option"
              aria-selected={i === activeIndex}
              data-hit-index={i}
              className={`book-find-result${i === activeIndex ? ' book-find-result-active' : ''}`}
              onClick={() => onSelectHit(i)}
            >
              <span className="book-find-result-meta">
                Page {hit.pageNumber} · {hit.chapterTitle}
              </span>
              <span className="book-find-result-snippet">{highlightSnippet(hit.snippet, query)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
