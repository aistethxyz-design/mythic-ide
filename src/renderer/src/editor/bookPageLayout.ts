/** How many text lines fit in a page pane (from computed styles). */
export function measureLinesPerPage(pane: HTMLElement | null, fallback = 17): number {
  if (!pane || pane.clientHeight <= 0) return fallback
  const style = getComputedStyle(pane)
  const lineHeight = parseFloat(style.lineHeight)
  const paddingTop = parseFloat(style.paddingTop)
  const paddingBottom = parseFloat(style.paddingBottom)
  if (!lineHeight) return fallback
  return Math.max(8, Math.floor((pane.clientHeight - paddingTop - paddingBottom) / lineHeight))
}

/** Average characters per line from pane width. */
export function measureCharsPerLine(pane: HTMLElement | null, fallback = 46): number {
  if (!pane || pane.clientWidth <= 0) return fallback
  const style = getComputedStyle(pane)
  const paddingLeft = parseFloat(style.paddingLeft)
  const paddingRight = parseFloat(style.paddingRight)
  const fontSize = parseFloat(style.fontSize) || 16
  const contentWidth = pane.clientWidth - paddingLeft - paddingRight
  return Math.max(24, Math.floor(contentWidth / (fontSize * 0.52)))
}

export function paneOverflows(pane: HTMLElement | null): boolean {
  if (!pane) return false
  return pane.scrollHeight > pane.clientHeight + 2
}

export interface PageMetrics {
  linesPerPage: number
  charsPerLine: number
}

export function measurePageMetrics(
  leftPane: HTMLElement | null,
  rightPane: HTMLElement | null,
  fallbackLines = 17
): PageMetrics {
  const leftLines = measureLinesPerPage(leftPane, fallbackLines)
  const rightLines = measureLinesPerPage(rightPane, fallbackLines)
  return {
    linesPerPage: Math.min(leftLines, rightLines),
    charsPerLine: measureCharsPerLine(leftPane ?? rightPane)
  }
}
