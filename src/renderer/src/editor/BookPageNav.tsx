import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

interface Props {
  leftPage: number
  rightPage: number
  totalPages: number
  onPrev: () => void
  onNext: () => void
  onGoToPage: (page: number) => void
  canPrev: boolean
  canNext: boolean
}

export function BookPageNav({
  leftPage,
  rightPage,
  totalPages,
  onPrev,
  onNext,
  onGoToPage,
  canPrev,
  canNext
}: Props): JSX.Element {
  const [draft, setDraft] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setDraft(String(leftPage))
  }, [leftPage, rightPage])

  const commitPage = (): void => {
    const n = parseInt(draft.trim(), 10)
    if (!Number.isFinite(n) || n < 1) {
      setDraft(String(leftPage))
      return
    }
    onGoToPage(Math.min(n, totalPages))
  }

  return (
    <div className="book-page-nav">
      <button
        type="button"
        className="book-nav-btn"
        onClick={onPrev}
        disabled={!canPrev}
        title="Previous page (Ctrl+Alt+← or Ctrl+PageUp)"
      >
        <ChevronLeft size={18} />
        <span>Previous</span>
      </button>

      <div className="book-page-jump">
        <span className="book-page-label">Page</span>
        <input
          ref={inputRef}
          type="text"
          inputMode="numeric"
          className="book-page-input"
          value={draft}
          onChange={(e) => setDraft(e.target.value.replace(/[^\d]/g, ''))}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              commitPage()
            }
          }}
          onBlur={commitPage}
          aria-label="Go to page number"
        />
        <span className="book-page-range">
          {leftPage === rightPage ? `of ${totalPages}` : `– ${rightPage} of ${totalPages}`}
        </span>
      </div>

      <button
        type="button"
        className="book-nav-btn"
        onClick={onNext}
        disabled={!canNext}
        title="Next page (Ctrl+Alt+→ or Ctrl+PageDown)"
      >
        <span>Next</span>
        <ChevronRight size={18} />
      </button>
    </div>
  )
}
