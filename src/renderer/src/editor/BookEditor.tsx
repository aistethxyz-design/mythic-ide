import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Maximize2, Minimize2, BookOpen, FileText, PenLine, FilePlus } from 'lucide-react'
import clsx from 'clsx'
import {
  blocksToBookHtml,
  blocksToMarkdown,
  parseBookMarkdown
} from '@shared/bookFormat'
import {
  applySpreadEdit,
  blocksForSpreadSide,
  findSpreadByPage,
  nextSpreadLocation,
  paginateBlocks,
  paginateMarkdown,
  prevSpreadLocation,
  spreadSideForBlockLine,
  type PaginationResult,
  type SpreadLocation
} from '@shared/bookPagination'
import type { BookOutline, Diagnostic } from '@shared/types'
import { domToMarkdown } from './bookDom'
import { normalizeEditablePane } from './bookDomNormalize'
import { chapterTitleFrom } from './bookMeta'
import { buildSpreadIndex, totalPagesFromIndex } from './bookSpreadIndex'
import {
  clearFindHighlights,
  findBlockInSpreads,
  highlightMatchInParagraph,
  searchManuscript,
  type BookSearchHit
} from './bookFind'
import { BookFindPanel } from './BookFindPanel'
import { BookPageNav } from './BookPageNav'
import { moveToAdjacentParagraph } from './bookEditNav'
import { measurePageMetrics, paneOverflows } from './bookPageLayout'
import { restoreSpreadCaret, saveSpreadCaret } from './bookSelection'
import { useMythicStore } from '../state/store'
import { useFileOps } from '../workspace/useFileOps'
import { joinPath } from '../utils/path'
import './book.css'

const EMPTY_DIAGS: Diagnostic[] = []
const LINES_PER_PAGE = 17

type ViewMode = 'spread' | 'focus'

interface Props {
  path: string
  value: string
}

function normalizePath(p: string): string {
  return p.replace(/\\/g, '/').toLowerCase()
}

function pathsEqual(a: string, b: string): boolean {
  return normalizePath(a) === normalizePath(b)
}

function chapterStartPage(
  outline: BookOutline | null,
  targetPath: string,
  contents: Map<string, string>
): number {
  if (!outline) return 1
  let page = 1
  for (const ch of outline.chapters) {
    if (pathsEqual(ch.filePath, targetPath)) return page
    const md = contents.get(ch.filePath) ?? ''
    const { spreads } = paginateMarkdown(md, page, LINES_PER_PAGE)
    page = spreads.length > 0 ? spreads[spreads.length - 1].rightPage + 1 : page + 2
  }
  return 1
}


export function BookEditor({ path, value }: Props): JSX.Element {
  const updateContent = useMythicStore((s) => s.updateContent)
  const tabs = useMythicStore((s) => s.tabs)
  const diagnostics = useMythicStore((s) => s.diagnostics[path] ?? EMPTY_DIAGS)
  const workspace = useMythicStore((s) => s.workspace)
  const { openFile, refreshTree } = useFileOps()
  const writingMode = useMythicStore((s) => s.writingMode)
  const toggleWritingMode = useMythicStore((s) => s.toggleWritingMode)

  const leftRef = useRef<HTMLDivElement>(null)
  const rightRef = useRef<HTMLDivElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const titleFocusedRef = useRef(false)
  const syncingRef = useRef(false)
  const pathRef = useRef(path)
  const spreadIndexRef = useRef(0)
  const pendingPageRef = useRef<number | null>(null)
  const pendingFindRef = useRef<BookSearchHit | null>(null)
  const pendingHighlightRef = useRef<BookSearchHit | null>(null)
  const frozenLayoutRef = useRef<PaginationResult | null>(null)
  const lastEmittedMdRef = useRef<string | null>(null)
  const lastRenderedSpreadRef = useRef(-1)
  const reflowTimerRef = useRef<number | null>(null)
  const composingRef = useRef(false)
  const overflowRef = useRef(false)

  const [spreadIndex, setSpreadIndex] = useState(0)
  const [viewMode, setViewMode] = useState<ViewMode>('spread')
  const [focusSide, setFocusSide] = useState<'left' | 'right'>('left')
  const [outline, setOutline] = useState<BookOutline | null>(null)
  const [chapterContents, setChapterContents] = useState<Map<string, string>>(new Map())

  const [findOpen, setFindOpen] = useState(false)
  const [findQuery, setFindQuery] = useState('')
  const [findIndex, setFindIndex] = useState(0)

  spreadIndexRef.current = spreadIndex
  pathRef.current = path

  const contentsMap = useMemo(() => {
    const map = new Map(chapterContents)
    for (const t of tabs) map.set(t.path, t.content)
    map.set(path, value)
    return map
  }, [chapterContents, tabs, path, value])

  const startPage = useMemo(
    () => chapterStartPage(outline, path, contentsMap),
    [outline, path, contentsMap]
  )

  const pagination = useMemo(
    () => paginateMarkdown(value, startPage, LINES_PER_PAGE),
    [value, startPage]
  )

  const spreadCount = pagination.spreads.length
  const safeSpreadIndex = Math.min(spreadIndex, Math.max(0, spreadCount - 1))
  const spread = pagination.spreads[safeSpreadIndex] ?? pagination.spreads[0]
  const leftPage = spread?.leftPage ?? startPage
  const rightPage = spread?.rightPage ?? startPage + 1

  const spreadIndexMap = useMemo(() => {
    if (!outline) return []
    return buildSpreadIndex(outline, contentsMap, LINES_PER_PAGE)
  }, [outline, contentsMap])

  const totalPages = totalPagesFromIndex(spreadIndexMap) || rightPage
  const chapterTitle = useMemo(() => chapterTitleFrom(path, value), [path, value])
  const showChapterTitle =
    safeSpreadIndex === 0 && (viewMode === 'spread' || (viewMode === 'focus' && focusSide === 'left'))

  const currentLocation = useMemo(
    (): SpreadLocation => ({
      filePath: path,
      spreadIndex: safeSpreadIndex,
      leftPage,
      rightPage
    }),
    [path, safeSpreadIndex, leftPage, rightPage]
  )

  const canPrev = prevSpreadLocation(spreadIndexMap, currentLocation) !== null
  const canNext = nextSpreadLocation(spreadIndexMap, currentLocation) !== null

  const searchHits = useMemo(() => {
    const chapters = outline
      ? outline.chapters.map((ch) => ({
          filePath: ch.filePath,
          text: contentsMap.get(ch.filePath) ?? ''
        }))
      : [{ filePath: path, text: value }]
    return searchManuscript(chapters, findQuery, outline, contentsMap, LINES_PER_PAGE)
  }, [outline, path, value, contentsMap, findQuery])

  const focusPageNum = focusSide === 'left' ? leftPage : rightPage

  const renderSpreadFromLayout = useCallback((layout: PaginationResult, idx: number) => {
    const leftEl = leftRef.current
    const rightEl = rightRef.current
    if (!leftEl || !rightEl) return
    syncingRef.current = true
    const active = layout.spreads[idx] ?? layout.spreads[0]
    const leftBlocks = active ? blocksForSpreadSide(layout.blocks, active, 'left') : []
    const rightBlocks = active ? blocksForSpreadSide(layout.blocks, active, 'right') : []
    leftEl.innerHTML = blocksToBookHtml(leftBlocks)
    rightEl.innerHTML = blocksToBookHtml(rightBlocks)
    syncingRef.current = false
  }, [])

  const paginateWithMetrics = useCallback(
    (blocks: ReturnType<typeof parseBookMarkdown>, pageStart: number) => {
      const { linesPerPage, charsPerLine } = measurePageMetrics(
        leftRef.current,
        rightRef.current,
        LINES_PER_PAGE
      )
      return paginateBlocks(blocks, pageStart, linesPerPage, charsPerLine)
    },
    []
  )

  const renderWithReflow = useCallback(
    (
      blocks: ReturnType<typeof parseBookMarkdown>,
      idx: number,
      pageStart: number,
      savedCaret: ReturnType<typeof saveSpreadCaret>
    ): PaginationResult => {
      let { linesPerPage, charsPerLine } = measurePageMetrics(
        leftRef.current,
        rightRef.current,
        LINES_PER_PAGE
      )
      let layout = paginateBlocks(blocks, pageStart, linesPerPage, charsPerLine)

      syncingRef.current = true
      renderSpreadFromLayout(layout, idx)

      for (let attempt = 0; attempt < 5; attempt++) {
        const leftOver = paneOverflows(leftRef.current)
        const rightOver = paneOverflows(rightRef.current)
        if (!leftOver && !rightOver) break
        linesPerPage = Math.max(8, linesPerPage - 1)
        layout = paginateBlocks(blocks, pageStart, linesPerPage, charsPerLine)
        renderSpreadFromLayout(layout, idx)
      }

      frozenLayoutRef.current = layout
      requestAnimationFrame(() => {
        restoreSpreadCaret(leftRef.current, rightRef.current, savedCaret)
        syncingRef.current = false
      })
      return layout
    },
    [renderSpreadFromLayout]
  )

  const repaginateAndRender = useCallback(
    (md: string, idx: number, pageStart: number) => {
      const blocks = parseBookMarkdown(md)
      renderWithReflow(blocks, idx, pageStart, null)
    },
    [renderWithReflow]
  )

  const applyPendingHighlight = useCallback(() => {
    const hit = pendingHighlightRef.current
    if (!hit || !pathsEqual(hit.filePath, pathRef.current)) return

    const md = contentsMap.get(path) ?? value
    const pageStart = chapterStartPage(outline, path, contentsMap)
    const { blocks, spreads } = paginateMarkdown(md, pageStart, LINES_PER_PAGE)
    const side = spreadSideForBlockLine(hit.blockLine, spreads, blocks)
    const root = side === 'right' ? rightRef.current : leftRef.current
    if (!root) return

    if (leftRef.current) clearFindHighlights(leftRef.current)
    if (rightRef.current) clearFindHighlights(rightRef.current)

    const node = root.querySelector(`[data-line="${hit.blockLine}"]`) as HTMLElement | null
    if (!node) return

    pendingHighlightRef.current = null
    highlightMatchInParagraph(node, hit.matchStart, hit.matchEnd)
  }, [outline, path, value, contentsMap])

  useEffect(() => {
    void (async () => {
      const o = await window.mythic.book.outline()
      setOutline(o)
      if (!o) return
      const map = new Map<string, string>()
      for (const ch of o.chapters) {
        const open = tabs.find((t) => pathsEqual(t.path, ch.filePath))
        if (open) map.set(ch.filePath, open.content)
        else {
          try {
            map.set(ch.filePath, await window.mythic.files.read(ch.filePath))
          } catch {
            map.set(ch.filePath, '')
          }
        }
      }
      setChapterContents(map)
    })()
  }, [tabs])

  useEffect(() => {
    const pending = pendingPageRef.current
    pendingPageRef.current = null
    const pendingFind = pendingFindRef.current
    pendingFindRef.current = null

    if (pending !== null && spreadIndexMap.length > 0) {
      const loc = findSpreadByPage(spreadIndexMap, pending)
      if (loc && pathsEqual(loc.filePath, path)) {
        setSpreadIndex(loc.spreadIndex)
        if (pendingFind) {
          pendingHighlightRef.current = pendingFind
          const md = contentsMap.get(path) ?? value
          const pageStart = chapterStartPage(outline, path, contentsMap)
          const { blocks, spreads } = paginateMarkdown(md, pageStart, LINES_PER_PAGE)
          setFocusSide(spreadSideForBlockLine(pendingFind.blockLine, spreads, blocks))
        }
        return
      }
    }

    if (pendingFind && pathsEqual(pendingFind.filePath, path) && outline) {
      const md = contentsMap.get(path) ?? value
      const pageStart = chapterStartPage(outline, path, contentsMap)
      const { blocks, spreads } = paginateMarkdown(md, pageStart, LINES_PER_PAGE)
      const { spreadIndex: si, side } = findBlockInSpreads(pendingFind.blockLine, spreads, blocks)
      setSpreadIndex(si)
      setFocusSide(side)
      pendingHighlightRef.current = pendingFind
      return
    }

    setSpreadIndex(0)
    setFocusSide('left')
    frozenLayoutRef.current = null
    lastEmittedMdRef.current = null
    lastRenderedSpreadRef.current = -1
  }, [path])

  useEffect(() => {
    const pending = pendingPageRef.current
    if (pending === null || spreadIndexMap.length === 0) return
    pendingPageRef.current = null
    const loc = findSpreadByPage(spreadIndexMap, pending)
    if (loc && pathsEqual(loc.filePath, path)) setSpreadIndex(loc.spreadIndex)
  }, [spreadIndexMap, path])

  useEffect(() => {
    if (safeSpreadIndex !== spreadIndex) setSpreadIndex(safeSpreadIndex)
  }, [safeSpreadIndex, spreadIndex])

  useEffect(() => {
    if (value === lastEmittedMdRef.current && lastRenderedSpreadRef.current === safeSpreadIndex) {
      return
    }
    lastRenderedSpreadRef.current = safeSpreadIndex
    if (value !== lastEmittedMdRef.current) {
      lastEmittedMdRef.current = null
    }
    repaginateAndRender(value, safeSpreadIndex, startPage)
    requestAnimationFrame(() => applyPendingHighlight())
  }, [value, safeSpreadIndex, startPage, repaginateAndRender, applyPendingHighlight])

  useEffect(() => {
    if (!findOpen || searchHits.length === 0) {
      if (leftRef.current) clearFindHighlights(leftRef.current)
      if (rightRef.current) clearFindHighlights(rightRef.current)
      return
    }
    const hit = searchHits[findIndex]
    if (!hit || !pathsEqual(hit.filePath, path)) return
    requestAnimationFrame(() => {
      const side = spreadSideForBlockLine(hit.blockLine, pagination.spreads, pagination.blocks)
      const root = side === 'right' ? rightRef.current : leftRef.current
      if (!root) return
      if (leftRef.current) clearFindHighlights(leftRef.current)
      if (rightRef.current) clearFindHighlights(rightRef.current)
      const node = root.querySelector(`[data-line="${hit.blockLine}"]`) as HTMLElement | null
      if (node) highlightMatchInParagraph(node, hit.matchStart, hit.matchEnd)
    })
  }, [findOpen, findIndex, searchHits, path, safeSpreadIndex, pagination])

  const mergeSpreadEdit = useCallback(
    (leftMd: string, rightMd: string) => {
      const layout =
        frozenLayoutRef.current ?? paginateWithMetrics(parseBookMarkdown(value), startPage)
      const leftBlocks = parseBookMarkdown(leftMd)
      const rightBlocks = parseBookMarkdown(rightMd)
      const editedBlocks = [...leftBlocks, ...rightBlocks]
      return applySpreadEdit(layout.blocks, layout.spreads, safeSpreadIndex, editedBlocks)
    },
    [value, startPage, safeSpreadIndex, paginateWithMetrics]
  )

  const readMarkdownFromPanes = useCallback((): string | null => {
    const leftEl = leftRef.current
    const rightEl = rightRef.current
    if (!leftEl || !rightEl) return null
    const mergedBlocks = mergeSpreadEdit(domToMarkdown(leftEl), domToMarkdown(rightEl))
    return blocksToMarkdown(mergedBlocks)
  }, [mergeSpreadEdit])

  const runReflow = useCallback(() => {
    const leftEl = leftRef.current
    const rightEl = rightRef.current
    if (!leftEl || !rightEl) return

    normalizeEditablePane(leftEl)
    normalizeEditablePane(rightEl)

    const mergedBlocks = mergeSpreadEdit(domToMarkdown(leftEl), domToMarkdown(rightEl))
    const merged = blocksToMarkdown(mergedBlocks)
    const savedCaret = saveSpreadCaret(leftEl, rightEl)

    renderWithReflow(mergedBlocks, safeSpreadIndex, startPage, savedCaret)
    lastRenderedSpreadRef.current = safeSpreadIndex
    overflowRef.current = false

    if (merged !== value) {
      lastEmittedMdRef.current = merged
      updateContent(pathRef.current, merged)
    }
  }, [mergeSpreadEdit, renderWithReflow, safeSpreadIndex, startPage, value, updateContent])

  const cancelReflowTimer = useCallback(() => {
    if (reflowTimerRef.current !== null) {
      window.clearTimeout(reflowTimerRef.current)
      reflowTimerRef.current = null
    }
  }, [])

  const scheduleReflowCheck = useCallback(
    (delay = 600) => {
      cancelReflowTimer()
      reflowTimerRef.current = window.setTimeout(() => {
        reflowTimerRef.current = null
        if (composingRef.current) return
        if (syncingRef.current) return
        if (paneOverflows(leftRef.current) || paneOverflows(rightRef.current)) {
          runReflow()
        }
      }, delay)
    },
    [cancelReflowTimer, runReflow]
  )

  const handleInput = useCallback(() => {
    if (syncingRef.current || composingRef.current) return

    const merged = readMarkdownFromPanes()
    if (merged === null) return
    if (merged === lastEmittedMdRef.current) return

    lastEmittedMdRef.current = merged
    updateContent(pathRef.current, merged)

    if (overflowRef.current || paneOverflows(leftRef.current) || paneOverflows(rightRef.current)) {
      overflowRef.current = true
      scheduleReflowCheck(200)
    } else {
      scheduleReflowCheck(900)
    }
  }, [readMarkdownFromPanes, updateContent, scheduleReflowCheck])

  const handleCompositionStart = useCallback(() => {
    composingRef.current = true
  }, [])

  const handleCompositionEnd = useCallback(() => {
    composingRef.current = false
    handleInput()
  }, [handleInput])

  const handlePaneFocus = useCallback(() => {
    try {
      document.execCommand('defaultParagraphSeparator', false, 'p')
    } catch {
      /* not supported in some environments */
    }
  }, [])

  const handlePaneBlur = useCallback((e: React.FocusEvent<HTMLDivElement>) => {
    if (syncingRef.current) return
    const next = e.relatedTarget as Node | null
    if (next && (leftRef.current?.contains(next) || rightRef.current?.contains(next))) {
      return
    }
    cancelReflowTimer()
    if (paneOverflows(leftRef.current) || paneOverflows(rightRef.current)) {
      runReflow()
    }
  }, [runReflow, cancelReflowTimer])

  const handlePaste = useCallback(
    (e: React.ClipboardEvent<HTMLDivElement>) => {
      e.preventDefault()
      const text = e.clipboardData.getData('text/plain')
      if (!text) return
      const lines = text.split(/\r?\n/)
      const html = lines
        .map((line) => (line ? line : '\u200B'))
        .join('\n')
      document.execCommand('insertText', false, html)
      handleInput()
      scheduleReflowCheck(200)
    },
    [handleInput, scheduleReflowCheck]
  )

  useEffect(() => {
    return () => {
      if (reflowTimerRef.current !== null) window.clearTimeout(reflowTimerRef.current)
    }
  }, [])

  const navigateToLocation = useCallback(
    async (loc: SpreadLocation) => {
      if (!pathsEqual(loc.filePath, pathRef.current)) {
        pendingPageRef.current = loc.leftPage
        await openFile(loc.filePath)
      }
      setSpreadIndex(loc.spreadIndex)
    },
    [openFile]
  )

  const flushAndNavigate = useCallback(
    (loc: SpreadLocation | null, fallback: () => void) => {
      cancelReflowTimer()
      if (paneOverflows(leftRef.current) || paneOverflows(rightRef.current)) {
        runReflow()
      } else {
        const merged = readMarkdownFromPanes()
        if (merged !== null && merged !== lastEmittedMdRef.current) {
          lastEmittedMdRef.current = merged
          updateContent(pathRef.current, merged)
        }
      }
      if (loc) void navigateToLocation(loc)
      else fallback()
    },
    [cancelReflowTimer, runReflow, readMarkdownFromPanes, updateContent, navigateToLocation]
  )

  const goPrev = useCallback(() => {
    if (viewMode === 'focus' && focusSide === 'right') {
      setFocusSide('left')
      return
    }
    const prev = prevSpreadLocation(spreadIndexMap, currentLocation)
    flushAndNavigate(prev, () => {})
    if (prev && viewMode === 'focus') setFocusSide('right')
  }, [spreadIndexMap, currentLocation, viewMode, focusSide, flushAndNavigate])

  const goNext = useCallback(() => {
    if (viewMode === 'focus' && focusSide === 'left') {
      setFocusSide('right')
      return
    }
    const next = nextSpreadLocation(spreadIndexMap, currentLocation)
    flushAndNavigate(next, () => {})
    if (next && viewMode === 'focus') setFocusSide('left')
  }, [spreadIndexMap, currentLocation, viewMode, focusSide, flushAndNavigate])

  useEffect(() => {
    const el = titleRef.current
    if (!el) return
    if (titleFocusedRef.current) return
    if (el.textContent !== chapterTitle) el.textContent = chapterTitle
  }, [chapterTitle, safeSpreadIndex, showChapterTitle])

  const commitChapterTitle = useCallback(
    (raw: string): boolean => {
      const trimmed = raw.replace(/\s+/g, ' ').trim()
      if (!trimmed) {
        if (titleRef.current) titleRef.current.textContent = chapterTitle
        return false
      }
      if (trimmed === chapterTitle) return false

      const lines = value.split(/\r?\n/)
      let updated = false
      for (let i = 0; i < lines.length; i++) {
        if (/^#\s+/.test(lines[i])) {
          lines[i] = `# ${trimmed}`
          updated = true
          break
        }
      }
      if (!updated) {
        const sceneIdx = lines.findIndex((l) => l.trim().startsWith('::scene'))
        const insertAt = sceneIdx >= 0 ? sceneIdx + 1 : 0
        lines.splice(insertAt, 0, '', `# ${trimmed}`, '')
      }
      const merged = lines.join('\n')

      // Do NOT cache lastEmittedMdRef here — we WANT the value effect to
      // re-render the panes so the hidden <h1> picks up the new title.
      // Otherwise the next keystroke in a page would read the stale h1 and
      // overwrite the title back to the old one.
      lastEmittedMdRef.current = null
      lastRenderedSpreadRef.current = -1
      updateContent(pathRef.current, merged)
      return true
    },
    [chapterTitle, value, updateContent]
  )

  const handleTitleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLHeadingElement>) => {
      const k = e.key
      const mod = e.ctrlKey || e.metaKey
      if (mod && !e.altKey && !e.shiftKey && k.toLowerCase() === 's') {
        e.preventDefault()
        const text = e.currentTarget.textContent ?? ''
        commitChapterTitle(text)
        return
      }
      if (mod && !e.altKey && !e.shiftKey && (k.toLowerCase() === 'b' || k.toLowerCase() === 'i' || k.toLowerCase() === 'u')) {
        e.preventDefault()
        return
      }
      if (k === 'Enter') {
        e.preventDefault()
        ;(e.currentTarget as HTMLElement).blur()
      } else if (k === 'Escape') {
        e.preventDefault()
        if (titleRef.current) titleRef.current.textContent = chapterTitle
        ;(e.currentTarget as HTMLElement).blur()
      }
    },
    [chapterTitle, commitChapterTitle]
  )

  const forceSave = useCallback(() => {
    const titleEl = titleRef.current
    if (titleEl && titleFocusedRef.current) {
      const committed = commitChapterTitle(titleEl.textContent ?? '')
      if (committed) return
    }
    const merged = readMarkdownFromPanes()
    if (merged === null) return
    if (merged === lastEmittedMdRef.current) return
    lastEmittedMdRef.current = merged
    updateContent(pathRef.current, merged)
  }, [readMarkdownFromPanes, updateContent, commitChapterTitle])

  const addNewChapter = useCallback(async () => {
    if (!workspace) return
    const title = window.prompt('Chapter title:', 'New Chapter')
    if (title === null) return
    const trimmed = title.trim() || 'New Chapter'

    let nextNum = 1
    if (outline) {
      for (const ch of outline.chapters) {
        const m = ch.filePath.replace(/\\/g, '/').split('/').pop()?.match(/^(\d+)/)
        if (m) nextNum = Math.max(nextNum, parseInt(m[1], 10) + 1)
      }
    }

    const num = String(nextNum).padStart(2, '0')
    const slug =
      trimmed
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'untitled'
    const fileName = `${num}-chapter-${slug}.md`
    const fullPath = joinPath(workspace.root.replace(/\\/g, '/'), fileName)
    const content = `::scene{id=${slug}-opening}\n\n# ${trimmed}\n\nBegin writing here.\n`

    try {
      await window.mythic.files.create(fullPath, content)
    } catch {
      const stamp = Date.now().toString(36)
      const altPath = joinPath(workspace.root.replace(/\\/g, '/'), `${num}-chapter-${slug}-${stamp}.md`)
      await window.mythic.files.create(altPath, content)
      await refreshTree()
      await openFile(altPath)
      return
    }
    await refreshTree()
    await openFile(fullPath)
  }, [workspace, outline, refreshTree, openFile])

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      const k = e.key
      const lower = typeof k === 'string' ? k.toLowerCase() : ''
      const mod = e.ctrlKey || e.metaKey

      if (mod && !e.altKey && !e.shiftKey && lower === 'f') {
        e.preventDefault()
        setFindOpen(true)
        return
      }
      if (mod && !e.altKey && !e.shiftKey && lower === 's') {
        e.preventDefault()
        forceSave()
        return
      }

      if (k === 'Escape' && viewMode === 'focus') {
        e.preventDefault()
        setViewMode('spread')
        return
      }

      if (e.ctrlKey && e.altKey && k === 'ArrowRight') {
        e.preventDefault()
        goNext()
        return
      }
      if (e.ctrlKey && e.altKey && k === 'ArrowLeft') {
        e.preventDefault()
        goPrev()
        return
      }
      if (e.ctrlKey && !e.altKey && k === 'PageDown') {
        e.preventDefault()
        goNext()
        return
      }
      if (e.ctrlKey && !e.altKey && k === 'PageUp') {
        e.preventDefault()
        goPrev()
        return
      }
      if (e.ctrlKey && e.altKey && k === 'ArrowDown') {
        e.preventDefault()
        moveToAdjacentParagraph(leftRef.current, rightRef.current, 'next')
        return
      }
      if (e.ctrlKey && e.altKey && k === 'ArrowUp') {
        e.preventDefault()
        moveToAdjacentParagraph(leftRef.current, rightRef.current, 'prev')
        return
      }

      if (k === 'Tab' && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault()
        if (!e.shiftKey) {
          document.execCommand('insertText', false, '\t')
        }
        return
      }
    },
    [viewMode, goNext, goPrev, forceSave]
  )

  const goToPage = useCallback(
    (pageNum: number) => {
      const loc = findSpreadByPage(spreadIndexMap, pageNum)
      if (!loc) return
      void navigateToLocation(loc)
      if (viewMode === 'focus') {
        setFocusSide(pageNum === loc.rightPage ? 'right' : 'left')
      }
    },
    [spreadIndexMap, navigateToLocation, viewMode]
  )

  const jumpToFindHit = useCallback(
    async (idx: number) => {
      const hit = searchHits[idx]
      if (!hit) return
      setFindIndex(idx)
      pendingHighlightRef.current = hit

      if (!pathsEqual(hit.filePath, pathRef.current)) {
        pendingFindRef.current = hit
        await openFile(hit.filePath)
        return
      }

      const md = contentsMap.get(path) ?? value
      const pageStart = chapterStartPage(outline, path, contentsMap)
      const { blocks, spreads } = paginateMarkdown(md, pageStart, LINES_PER_PAGE)
      const { spreadIndex: si, side } = findBlockInSpreads(hit.blockLine, spreads, blocks)
      if (si !== safeSpreadIndex) setSpreadIndex(si)
      setFocusSide(side)
    },
    [searchHits, path, value, contentsMap, outline, safeSpreadIndex, openFile]
  )

  const goFindNext = useCallback(() => {
    if (searchHits.length === 0) return
    void jumpToFindHit((findIndex + 1) % searchHits.length)
  }, [searchHits, findIndex, jumpToFindHit])

  const goFindPrev = useCallback(() => {
    if (searchHits.length === 0) return
    void jumpToFindHit((findIndex - 1 + searchHits.length) % searchHits.length)
  }, [searchHits, findIndex, jumpToFindHit])

  useEffect(() => {
    setFindIndex(0)
  }, [findQuery])

  useEffect(() => {
    function handler(e: Event): void {
      const detail = (e as CustomEvent).detail as { path: string; line: number }
      if (!pathsEqual(detail.path, pathRef.current)) return
      const el = leftRef.current?.querySelector(`[data-line="${detail.line}"]`)
        ?? rightRef.current?.querySelector(`[data-line="${detail.line}"]`)
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' })
        el.classList.add('book-issue-highlight')
        setTimeout(() => el.classList.remove('book-issue-highlight'), 2500)
      }
    }
    window.addEventListener('mythic:reveal', handler)
    return () => window.removeEventListener('mythic:reveal', handler)
  }, [])

  useEffect(() => {
    for (const root of [leftRef.current, rightRef.current]) {
      if (!root) continue
      root.querySelectorAll('.book-issue-highlight').forEach((n) => {
        if (!n.classList.contains('book-issue-temp')) n.classList.remove('book-issue-highlight')
      })
      for (const d of diagnostics) {
        root.querySelector(`[data-line="${d.line}"]`)?.classList.add('book-issue-highlight')
      }
    }
  }, [diagnostics, safeSpreadIndex])

  useEffect(() => {
    function onKey(e: KeyboardEvent): void {
      if (e.key === 'F11') {
        e.preventDefault()
        setViewMode((m) => (m === 'focus' ? 'spread' : 'focus'))
      }
      const mod = e.ctrlKey || e.metaKey
      if (mod && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault()
        forceSave()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [forceSave])


  return (
    <div
      className={clsx(
        'book-page-shell',
        viewMode === 'focus' && 'book-focus-mode',
        writingMode && 'book-writing-room'
      )}
    >
      <div className="book-toolbar">
        <button
          type="button"
          className="book-toolbar-btn"
          onClick={() => void addNewChapter()}
          title="Create a new chapter file"
        >
          <FilePlus size={16} />
          <span>New chapter</span>
        </button>
        <button
          type="button"
          className={clsx('book-toolbar-btn', writingMode && 'book-toolbar-btn-active')}
          onClick={() => toggleWritingMode()}
          title="Writing room — hide sidebars (Ctrl+Shift+M)"
        >
          <PenLine size={16} />
          <span>{writingMode ? 'Writing room' : 'Expand'}</span>
        </button>
        <button
          type="button"
          className={clsx('book-toolbar-btn', viewMode === 'spread' && 'book-toolbar-btn-active')}
          onClick={() => setViewMode('spread')}
          title="Two-page spread"
        >
          <BookOpen size={16} />
          <span>Spread</span>
        </button>
        <button
          type="button"
          className={clsx('book-toolbar-btn', viewMode === 'focus' && 'book-toolbar-btn-active')}
          onClick={() => setViewMode('focus')}
          title="Focus on one page (F11)"
        >
          <FileText size={16} />
          <span>Focus page</span>
        </button>
        <button
          type="button"
          className="book-toolbar-btn"
          onClick={() => setViewMode((m) => (m === 'focus' ? 'spread' : 'focus'))}
          title="Toggle fullscreen page (F11)"
        >
          {viewMode === 'focus' ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
        </button>
        {viewMode === 'focus' ? (
          <span className="book-toolbar-hint">Page {focusPageNum} · Esc to exit focus</span>
        ) : (
          <span className="book-toolbar-hint">
            Ctrl+Alt+←/→ page · Ctrl+Alt+↑/↓ paragraph · Enter new ¶
          </span>
        )}
      </div>

      <BookFindPanel
        open={findOpen}
        query={findQuery}
        hits={searchHits}
        activeIndex={findIndex}
        onQueryChange={setFindQuery}
        onSelectHit={(i) => void jumpToFindHit(i)}
        onNext={goFindNext}
        onPrev={goFindPrev}
        onClose={() => {
          setFindOpen(false)
          setFindQuery('')
          if (leftRef.current) clearFindHighlights(leftRef.current)
          if (rightRef.current) clearFindHighlights(rightRef.current)
        }}
      />

      <div className="book-stage">
        <div className={clsx('book-physical', viewMode === 'focus' && 'book-physical-focus')}>
          <div className="book-cover-lip" aria-hidden="true" />
          <div className={clsx('book-open', viewMode === 'focus' && 'book-open-focus')}>
            {(viewMode === 'spread' || focusSide === 'left') && (
              <div className="book-page-number book-page-number-left">{leftPage}</div>
            )}
            {(viewMode === 'spread' || focusSide === 'right') && (
              <div className="book-page-number book-page-number-right">{rightPage}</div>
            )}

            <div className={clsx('book-spread-panes', viewMode === 'focus' && 'book-spread-panes-focus')}>
              <div
                className={clsx(
                  'book-page-slot',
                  viewMode === 'focus' && focusSide !== 'left' && 'book-page-pane-hidden'
                )}
              >
                {showChapterTitle && (
                  <div className="book-page-chapter-title">
                    <h2
                      ref={titleRef}
                      className="book-chapter-title-editable"
                      contentEditable
                      suppressContentEditableWarning
                      spellCheck
                      onFocus={() => {
                        titleFocusedRef.current = true
                      }}
                      onBlur={(e) => {
                        titleFocusedRef.current = false
                        commitChapterTitle(e.currentTarget.textContent ?? '')
                      }}
                      onKeyDown={handleTitleKeyDown}
                      onPaste={(e) => {
                        e.preventDefault()
                        const t = e.clipboardData.getData('text/plain').replace(/\s+/g, ' ').trim()
                        if (t) document.execCommand('insertText', false, t)
                      }}
                      role="textbox"
                      aria-label="Chapter title (editable)"
                    />
                  </div>
                )}
                <div
                  ref={leftRef}
                  className={clsx(
                    'book-page-pane book-page-pane-left',
                    showChapterTitle && 'book-page-pane-titled'
                  )}
                  contentEditable
                  suppressContentEditableWarning
                  spellCheck
                  onInput={handleInput}
                  onKeyDown={handleKeyDown}
                  onFocus={handlePaneFocus}
                  onBlur={handlePaneBlur}
                  onPaste={handlePaste}
                  onCompositionStart={handleCompositionStart}
                  onCompositionEnd={handleCompositionEnd}
                  role="textbox"
                  aria-label={`Left page ${leftPage}: ${chapterTitle}`}
                  aria-hidden={viewMode === 'focus' && focusSide !== 'left'}
                />
              </div>
              <div className="book-spine" aria-hidden="true" hidden={viewMode === 'focus'} />
              <div
                className={clsx(
                  'book-page-slot',
                  viewMode === 'focus' && focusSide !== 'right' && 'book-page-pane-hidden'
                )}
              >
                <div
                  ref={rightRef}
                  className="book-page-pane book-page-pane-right"
                  contentEditable
                  suppressContentEditableWarning
                  spellCheck
                  onInput={handleInput}
                  onKeyDown={handleKeyDown}
                  onFocus={handlePaneFocus}
                  onBlur={handlePaneBlur}
                  onPaste={handlePaste}
                  onCompositionStart={handleCompositionStart}
                  onCompositionEnd={handleCompositionEnd}
                  role="textbox"
                  aria-label={`Right page ${rightPage}: ${chapterTitle}`}
                  aria-hidden={viewMode === 'focus' && focusSide !== 'right'}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      <BookPageNav
        leftPage={viewMode === 'focus' ? focusPageNum : leftPage}
        rightPage={viewMode === 'focus' ? focusPageNum : rightPage}
        totalPages={totalPages}
        onPrev={goPrev}
        onNext={goNext}
        onGoToPage={goToPage}
        canPrev={canPrev || (viewMode === 'focus' && focusSide === 'right')}
        canNext={canNext || (viewMode === 'focus' && focusSide === 'left')}
      />
    </div>
  )
}
