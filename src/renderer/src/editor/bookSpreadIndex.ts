import { paginateMarkdown, type SpreadLocation } from '@shared/bookPagination'
import type { BookOutline } from '@shared/types'

/** Build a book-wide spread index from outline chapters and their markdown. */
export function buildSpreadIndex(
  outline: BookOutline,
  contentsByPath: Map<string, string>,
  linesPerPage = 14
): SpreadLocation[] {
  const index: SpreadLocation[] = []
  let nextPage = 1

  for (const ch of outline.chapters) {
    const md = contentsByPath.get(ch.filePath) ?? ''
    const { spreads } = paginateMarkdown(md, nextPage, linesPerPage)
    for (let i = 0; i < spreads.length; i++) {
      const s = spreads[i]
      index.push({
        filePath: ch.filePath,
        spreadIndex: i,
        leftPage: s.leftPage,
        rightPage: s.rightPage
      })
    }
    if (spreads.length > 0) {
      nextPage = spreads[spreads.length - 1].rightPage + 1
    } else {
      nextPage += 2
    }
  }

  return index
}

export function totalPagesFromIndex(index: SpreadLocation[]): number {
  if (index.length === 0) return 0
  return index[index.length - 1].rightPage
}
