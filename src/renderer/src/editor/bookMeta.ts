import { extractChapterTitle } from '@shared/bookFormat'

/** Derive left/right page numbers from chapter file prefix (01- -> 1,2). */
export function pageNumbersFromPath(path: string): { left: number; right: number } {
  const name = path.replace(/\\/g, '/').split('/').pop() ?? ''
  const m = name.match(/^(\d+)/)
  const ch = m ? parseInt(m[1], 10) : 1
  return { left: ch * 2 - 1, right: ch * 2 }
}

export function chapterTitleFrom(path: string, markdown: string): string {
  const fallback = path
    .replace(/\\/g, '/')
    .split('/')
    .pop()
    ?.replace(/\.md$/i, '')
    .replace(/^\d+-/, '')
    .replace(/-/g, ' ') ?? 'Untitled'
  return extractChapterTitle(markdown, fallback)
}

/** Short running header (max ~28 chars). */
export function runningHeader(title: string): string {
  if (title.length <= 32) return title
  return title.slice(0, 29).trimEnd() + '…'
}
