import { blocksToMarkdown, parseBookMarkdown, type BookBlock } from './bookFormat'

/** Estimate how many text lines a block occupies on a printed page. */
export function estimateBlockLines(block: BookBlock, charsPerLine = 46): number {
  switch (block.type) {
    case 'chapter':
    case 'scene-meta':
      return 0
    case 'break':
      return 3
    case 'paragraph': {
      let lines = Math.max(1, Math.ceil(block.text.length / charsPerLine))
      if (block.isFirstAfterChapter) lines += 1
      return lines
    }
  }
}

export interface BookSpread {
  leftPage: number
  rightPage: number
  /** Block indices on the left page of this spread. */
  leftBlockIndices: number[]
  /** Block indices on the right page of this spread. */
  rightBlockIndices: number[]
  /** All block indices (left, then right). */
  blockIndices: number[]
}

export interface PaginationResult {
  blocks: BookBlock[]
  spreads: BookSpread[]
}

/** Split a spread's blocks between left/right; respect page line caps. */
function splitSpreadBlocks(
  indices: number[],
  blocks: BookBlock[],
  linesPerPage: number,
  isFirstSpread: boolean,
  charsPerLine = 46
): { leftBlockIndices: number[]; rightBlockIndices: number[] } {
  const leftCap = Math.max(8, isFirstSpread ? linesPerPage - 4 : linesPerPage)
  const rightCap = linesPerPage
  let leftLines = 0
  let rightLines = 0
  const leftBlockIndices: number[] = []
  const rightBlockIndices: number[] = []

  for (const i of indices) {
    const w = estimateBlockLines(blocks[i], charsPerLine)
    const fitsLeft = leftLines + w <= leftCap
    const fitsRight = rightLines + w <= rightCap

    if (fitsLeft && (!fitsRight || leftLines <= rightLines)) {
      leftBlockIndices.push(i)
      leftLines += w
    } else if (fitsRight) {
      rightBlockIndices.push(i)
      rightLines += w
    } else if (leftLines <= rightLines) {
      leftBlockIndices.push(i)
      leftLines += w
    } else {
      rightBlockIndices.push(i)
      rightLines += w
    }
  }

  return { leftBlockIndices, rightBlockIndices }
}

/** Pack blocks into spreads; overflow moves to the next page/spread. */
export function paginateBlocks(
  blocks: BookBlock[],
  startPageNum: number,
  linesPerPage = 14,
  charsPerLine = 46
): PaginationResult {
  const spreads: BookSpread[] = []
  let spreadIndices: number[] = []
  let spreadLines = 0
  const spreadCapacity = linesPerPage * 2

  const flushSpread = (): void => {
    const isFirst = spreads.length === 0
    const { leftBlockIndices, rightBlockIndices } = splitSpreadBlocks(
      spreadIndices,
      blocks,
      linesPerPage,
      isFirst,
      charsPerLine
    )
    const pageBase = startPageNum + spreads.length * 2
    spreads.push({
      leftPage: pageBase,
      rightPage: pageBase + 1,
      leftBlockIndices,
      rightBlockIndices,
      blockIndices: [...leftBlockIndices, ...rightBlockIndices]
    })
    spreadIndices = []
    spreadLines = 0
  }

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i]
    const weight = estimateBlockLines(block, charsPerLine)

    if (weight === 0) {
      if (spreadIndices.length === 0) spreadIndices.push(i)
      else if (block.type === 'scene-meta') spreadIndices.push(i)
      continue
    }

    const cap = spreads.length === 0 ? spreadCapacity - 4 : spreadCapacity
    if (spreadLines + weight > cap && spreadIndices.length > 0) {
      flushSpread()
    }

    spreadIndices.push(i)
    spreadLines += weight
  }

  if (spreadIndices.length > 0 || spreads.length === 0) {
    flushSpread()
  }

  return { blocks, spreads }
}

export function paginateMarkdown(
  markdown: string,
  startPageNum: number,
  linesPerPage = 14,
  charsPerLine = 46
): PaginationResult {
  return paginateBlocks(parseBookMarkdown(markdown), startPageNum, linesPerPage, charsPerLine)
}

export function blocksForSpread(blocks: BookBlock[], spread: BookSpread): BookBlock[] {
  return spread.blockIndices.map((i) => blocks[i]).filter(Boolean)
}

export function blocksForSpreadSide(
  blocks: BookBlock[],
  spread: BookSpread,
  side: 'left' | 'right'
): BookBlock[] {
  const indices = side === 'left' ? spread.leftBlockIndices : spread.rightBlockIndices
  return indices.map((i) => blocks[i]).filter(Boolean)
}

/** Which book page a source block line appears on. */
export function pageForBlockLine(
  blockLine: number,
  spreads: BookSpread[],
  blocks: BookBlock[]
): number {
  for (const sp of spreads) {
    for (const bi of sp.leftBlockIndices) {
      if (blocks[bi]?.line === blockLine) return sp.leftPage
    }
    for (const bi of sp.rightBlockIndices) {
      if (blocks[bi]?.line === blockLine) return sp.rightPage
    }
  }
  return spreads[0]?.leftPage ?? 1
}

export function spreadSideForBlockLine(
  blockLine: number,
  spreads: BookSpread[],
  blocks: BookBlock[]
): 'left' | 'right' {
  for (const sp of spreads) {
    for (const bi of sp.leftBlockIndices) {
      if (blocks[bi]?.line === blockLine) return 'left'
    }
    for (const bi of sp.rightBlockIndices) {
      if (blocks[bi]?.line === blockLine) return 'right'
    }
  }
  return 'left'
}

/** Replace blocks belonging to one spread after an in-place edit. */
export function applySpreadEdit(
  blocks: BookBlock[],
  spreads: BookSpread[],
  spreadIndex: number,
  editedBlocks: BookBlock[]
): BookBlock[] {
  const spread = spreads[spreadIndex]
  if (!spread || spread.blockIndices.length === 0) {
    return editedBlocks.length > 0 ? [...blocks, ...editedBlocks] : blocks
  }

  const start = spread.blockIndices[0]
  const end = spread.blockIndices[spread.blockIndices.length - 1] + 1
  const next = [...blocks]
  next.splice(start, end - start, ...editedBlocks)
  return next
}

export function markdownFromSpreadEdit(
  markdown: string,
  spreadIndex: number,
  startPageNum: number,
  editedSpreadMd: string,
  linesPerPage = 14
): string {
  const { blocks, spreads } = paginateMarkdown(markdown, startPageNum, linesPerPage)
  const editedBlocks = parseBookMarkdown(editedSpreadMd)
  const merged = applySpreadEdit(blocks, spreads, spreadIndex, editedBlocks)
  return blocksToMarkdown(merged)
}

export interface SpreadLocation {
  filePath: string
  spreadIndex: number
  leftPage: number
  rightPage: number
}

/** Locate which spread contains a given book page number. */
export function findSpreadByPage(
  index: SpreadLocation[],
  pageNum: number
): SpreadLocation | null {
  if (index.length === 0 || pageNum < 1) return null
  for (const loc of index) {
    if (pageNum >= loc.leftPage && pageNum <= loc.rightPage) return loc
  }
  const last = index[index.length - 1]
  if (pageNum > last.rightPage) return last
  return index[0]
}

export function nextSpreadLocation(
  index: SpreadLocation[],
  current: SpreadLocation
): SpreadLocation | null {
  const i = index.findIndex(
    (l) => l.filePath === current.filePath && l.spreadIndex === current.spreadIndex
  )
  if (i < 0) return null
  return index[i + 1] ?? null
}

export function prevSpreadLocation(
  index: SpreadLocation[],
  current: SpreadLocation
): SpreadLocation | null {
  const i = index.findIndex(
    (l) => l.filePath === current.filePath && l.spreadIndex === current.spreadIndex
  )
  if (i < 0) return null
  return index[i - 1] ?? null
}
