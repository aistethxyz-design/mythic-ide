import { parseBookMarkdown } from '@shared/bookFormat'
import {
  pageForBlockLine,
  paginateMarkdown,
  type BookSpread
} from '@shared/bookPagination'
import type { BookBlock } from '@shared/bookFormat'
import type { BookOutline } from '@shared/types'

export interface BookSearchHit {
  id: string
  filePath: string
  blockLine: number
  pageNumber: number
  chapterTitle: string
  snippet: string
  /** Match range inside the plain paragraph text. */
  matchStart: number
  matchEnd: number
}

function normalizePath(p: string): string {
  return p.replace(/\\/g, '/').toLowerCase()
}

function chapterTitleFromPath(filePath: string, outline: BookOutline | null): string {
  if (!outline) {
    return filePath.split(/[/\\]/).pop()?.replace(/\.md$/i, '') ?? 'Chapter'
  }
  const hit = outline.chapters.find((c) => normalizePath(c.filePath) === normalizePath(filePath))
  return hit?.title ?? filePath.split(/[/\\]/).pop()?.replace(/\.md$/i, '') ?? 'Chapter'
}

function chapterStartPage(
  outline: BookOutline,
  targetPath: string,
  contents: Map<string, string>,
  linesPerPage: number
): number {
  let page = 1
  for (const ch of outline.chapters) {
    if (normalizePath(ch.filePath) === normalizePath(targetPath)) return page
    const md = contents.get(ch.filePath) ?? ''
    const { spreads } = paginateMarkdown(md, page, linesPerPage)
    page = spreads.length > 0 ? spreads[spreads.length - 1].rightPage + 1 : page + 2
  }
  return 1
}

function snippetAround(text: string, start: number, end: number, radius = 42): string {
  const left = Math.max(0, start - radius)
  const right = Math.min(text.length, end + radius)
  let s = text.slice(left, right).replace(/\s+/g, ' ').trim()
  if (left > 0) s = '…' + s
  if (right < text.length) s = s + '…'
  return s
}

function hitsInChapter(
  filePath: string,
  text: string,
  query: string,
  outline: BookOutline | null,
  contents: Map<string, string>,
  linesPerPage: number
): BookSearchHit[] {
  const needle = query.trim().toLowerCase()
  if (!needle) return []

  const startPage = outline
    ? chapterStartPage(outline, filePath, contents, linesPerPage)
    : 1
  const { blocks, spreads } = paginateMarkdown(text, startPage, linesPerPage)
  const title = chapterTitleFromPath(filePath, outline)
  const hits: BookSearchHit[] = []
  let hitNum = 0

  for (const block of blocks) {
    if (block.type !== 'paragraph') continue
    const plain = block.text
    const lower = plain.toLowerCase()
    let from = 0
    while (from < lower.length) {
      const idx = lower.indexOf(needle, from)
      if (idx < 0) break
      hits.push({
        id: `${normalizePath(filePath)}:${block.line}:${idx}:${hitNum++}`,
        filePath,
        blockLine: block.line,
        pageNumber: pageForBlockLine(block.line, spreads, blocks),
        chapterTitle: title,
        snippet: snippetAround(plain, idx, idx + needle.length),
        matchStart: idx,
        matchEnd: idx + needle.length
      })
      from = idx + Math.max(1, needle.length)
    }
  }

  return hits
}

export function searchManuscript(
  chapters: Array<{ filePath: string; text: string }>,
  query: string,
  outline: BookOutline | null,
  contents: Map<string, string>,
  linesPerPage = 14
): BookSearchHit[] {
  const q = query.trim()
  if (!q) return []
  const out: BookSearchHit[] = []
  for (const ch of chapters) {
    out.push(...hitsInChapter(ch.filePath, ch.text, q, outline, contents, linesPerPage))
  }
  return out
}

/** Highlight a match inside a paragraph element without breaking sigil spans. */
export function highlightMatchInParagraph(
  el: HTMLElement,
  matchStart: number,
  matchEnd: number
): void {
  const fullText = el.textContent ?? ''
  if (matchEnd <= matchStart || matchStart >= fullText.length) {
    el.classList.add('book-find-active')
    return
  }

  let pos = 0
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  let startNode: Text | null = null
  let startOff = 0
  let endNode: Text | null = null
  let endOff = 0

  while (walker.nextNode()) {
    const node = walker.currentNode as Text
    const len = node.textContent?.length ?? 0
    if (!startNode && pos + len > matchStart) {
      startNode = node
      startOff = matchStart - pos
    }
    if (!endNode && pos + len >= matchEnd) {
      endNode = node
      endOff = matchEnd - pos
      break
    }
    pos += len
  }

  if (!startNode || !endNode) {
    el.classList.add('book-find-active')
    return
  }

  const range = document.createRange()
  range.setStart(startNode, Math.max(0, startOff))
  range.setEnd(endNode, Math.max(0, endOff))
  const mark = document.createElement('mark')
  mark.className = 'book-find-mark book-find-active'
  try {
    range.surroundContents(mark)
    mark.scrollIntoView({ block: 'center', behavior: 'smooth' })
  } catch {
    el.classList.add('book-find-active')
    el.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }
}

export function clearFindHighlights(root: HTMLElement): void {
  root.querySelectorAll('mark.book-find-mark').forEach((m) => {
    const parent = m.parentNode
    if (!parent) return
    parent.replaceChild(document.createTextNode(m.textContent ?? ''), m)
    parent.normalize()
  })
  root.querySelectorAll('.book-find-active').forEach((n) => n.classList.remove('book-find-active'))
}

export function findBlockInSpreads(
  blockLine: number,
  spreads: BookSpread[],
  blocks: BookBlock[]
): { spreadIndex: number; side: 'left' | 'right' } {
  for (let si = 0; si < spreads.length; si++) {
    for (const bi of spreads[si].leftBlockIndices) {
      if (blocks[bi]?.line === blockLine) return { spreadIndex: si, side: 'left' }
    }
    for (const bi of spreads[si].rightBlockIndices) {
      if (blocks[bi]?.line === blockLine) return { spreadIndex: si, side: 'right' }
    }
  }
  return { spreadIndex: 0, side: 'left' }
}
