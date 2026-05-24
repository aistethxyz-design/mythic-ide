/** Paragraph navigation helpers for the book editor (dual-pane spread). */

function paragraphsInSpread(leftRoot: HTMLElement | null, rightRoot: HTMLElement | null): HTMLElement[] {
  const out: HTMLElement[] = []
  for (const root of [leftRoot, rightRoot]) {
    if (!root) continue
    out.push(...Array.from(root.querySelectorAll<HTMLElement>('p.book-para, p.book-para-first')))
  }
  return out
}

function activeParagraph(
  leftRoot: HTMLElement | null,
  rightRoot: HTMLElement | null
): HTMLElement | null {
  const sel = window.getSelection()
  if (!sel || sel.rangeCount === 0) return null
  let node: Node | null = sel.anchorNode
  while (node) {
    if (node instanceof HTMLElement && node.matches('p.book-para, p.book-para-first')) {
      return node
    }
    node = node.parentNode
  }
  const paras = paragraphsInSpread(leftRoot, rightRoot)
  return paras[0] ?? null
}

function focusParagraph(el: HTMLElement): void {
  const range = document.createRange()
  range.selectNodeContents(el)
  range.collapse(true)
  const sel = window.getSelection()
  sel?.removeAllRanges()
  sel?.addRange(range)
  el.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
}

export function moveToAdjacentParagraph(
  leftRoot: HTMLElement | null,
  rightRoot: HTMLElement | null,
  direction: 'next' | 'prev'
): boolean {
  const paras = paragraphsInSpread(leftRoot, rightRoot)
  if (paras.length === 0) return false

  const current = activeParagraph(leftRoot, rightRoot)
  let idx = current ? paras.indexOf(current) : -1
  if (idx < 0) idx = 0
  else if (direction === 'next') idx = Math.min(paras.length - 1, idx + 1)
  else idx = Math.max(0, idx - 1)

  focusParagraph(paras[idx])
  return true
}
