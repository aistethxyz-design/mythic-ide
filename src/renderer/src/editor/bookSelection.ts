/** Save and restore caret position across spread re-renders. */

export interface SavedCaret {
  /** Plain text before the caret within the active paragraph (for matching). */
  prefix: string
  /** Character offset from start of active paragraph. */
  offset: number
  /** Which pane had focus. */
  side: 'left' | 'right'
  /** Paragraph index within the pane. */
  paraIndex: number
  /** Combined index across left + right paragraphs (left first). */
  globalParaIndex: number
  /** Total paragraph text length (for clamping offset). */
  paraTextLength: number
}

function paraSelector(): string {
  return 'p.book-para, p.book-para-first, p'
}

function paragraphsIn(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(paraSelector()))
}

function activeParagraphIn(root: HTMLElement | null): HTMLElement | null {
  const sel = window.getSelection()
  if (!sel || sel.rangeCount === 0 || !root) return null
  let node: Node | null = sel.anchorNode
  while (node && node !== root) {
    if (node instanceof HTMLElement && node.matches(paraSelector())) {
      return node
    }
    node = node.parentNode
  }
  return null
}

function offsetInParagraph(para: HTMLElement): number {
  const sel = window.getSelection()
  if (!sel || sel.rangeCount === 0) return 0
  const range = sel.getRangeAt(0)
  if (!para.contains(range.startContainer)) return 0
  const pre = document.createRange()
  pre.selectNodeContents(para)
  pre.setEnd(range.startContainer, range.startOffset)
  return pre.toString().length
}

function plainParagraphText(para: HTMLElement): string {
  return para.textContent ?? ''
}

export function saveSpreadCaret(
  leftRoot: HTMLElement | null,
  rightRoot: HTMLElement | null
): SavedCaret | null {
  const leftParas = leftRoot ? paragraphsIn(leftRoot) : []
  for (const side of ['left', 'right'] as const) {
    const root = side === 'left' ? leftRoot : rightRoot
    if (!root) continue
    const para = activeParagraphIn(root)
    if (!para) continue
    const offset = offsetInParagraph(para)
    const text = plainParagraphText(para)
    const localIndex = paragraphsIn(root).indexOf(para)
    const globalParaIndex = side === 'left' ? localIndex : leftParas.length + localIndex
    return {
      side,
      offset,
      paraIndex: localIndex,
      globalParaIndex,
      paraTextLength: text.length,
      prefix: text.slice(0, Math.min(offset, 120))
    }
  }
  return null
}

function findParagraphByPrefix(root: HTMLElement | null, prefix: string): HTMLElement | null {
  if (!root) return null
  const paras = root.querySelectorAll<HTMLElement>(paraSelector())
  if (paras.length === 0) return null
  if (!prefix) return paras[0]

  let best: HTMLElement | null = null
  let bestScore = -1
  for (const p of paras) {
    const text = plainParagraphText(p)
    if (text.startsWith(prefix)) return p
    const len = commonPrefixLength(text, prefix)
    if (len > bestScore) {
      bestScore = len
      best = p
    }
  }
  return best
}

function commonPrefixLength(a: string, b: string): number {
  const n = Math.min(a.length, b.length)
  let i = 0
  while (i < n && a[i] === b[i]) i++
  return i
}

function setCaretInParagraph(para: HTMLElement, offset: number): void {
  const range = document.createRange()
  const sel = window.getSelection()
  let remaining = offset

  function walk(node: Node): boolean {
    if (node.nodeType === Node.TEXT_NODE) {
      const len = node.textContent?.length ?? 0
      if (remaining <= len) {
        range.setStart(node, remaining)
        range.collapse(true)
        return true
      }
      remaining -= len
      return false
    }
    for (const child of Array.from(node.childNodes)) {
      if (walk(child)) return true
    }
    return false
  }

  if (!walk(para)) {
    range.selectNodeContents(para)
    range.collapse(false)
  }

  sel?.removeAllRanges()
  sel?.addRange(range)
}

export function restoreSpreadCaret(
  leftRoot: HTMLElement | null,
  rightRoot: HTMLElement | null,
  saved: SavedCaret | null
): void {
  if (!saved) return
  const leftParas = leftRoot ? paragraphsIn(leftRoot) : []
  const rightParas = rightRoot ? paragraphsIn(rightRoot) : []
  const all = [...leftParas, ...rightParas]
  if (all.length === 0) return

  const pickParaByGlobalIndex = (idx: number): HTMLElement | null => {
    if (idx < 0 || idx >= all.length) return null
    return all[idx]
  }

  let para = pickParaByGlobalIndex(saved.globalParaIndex)

  if (para) {
    const text = plainParagraphText(para)
    if (saved.prefix && !text.startsWith(saved.prefix)) {
      const byPrefix = findParagraphByPrefix(leftRoot, saved.prefix) ?? findParagraphByPrefix(rightRoot, saved.prefix)
      if (byPrefix) para = byPrefix
    }
  } else {
    para = findParagraphByPrefix(leftRoot, saved.prefix) ?? findParagraphByPrefix(rightRoot, saved.prefix)
  }

  if (!para) return
  const len = plainParagraphText(para).length
  setCaretInParagraph(para, Math.min(saved.offset, len))
}
