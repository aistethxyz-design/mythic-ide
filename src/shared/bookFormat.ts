/**
 * Converts between stored Markdown (for graph indexing) and book-style blocks
 * the author sees while writing — no raw # headings or ::scene syntax in view.
 */

export type BookBlock =
  | { type: 'scene-meta'; raw: string; id?: string; line: number }
  | { type: 'chapter'; text: string; line: number }
  | { type: 'paragraph'; text: string; line: number; isFirstAfterChapter: boolean }
  | { type: 'break'; line: number }

const SCENE_LINE = /^::scene(?:\{([^}]*)\})?\s*$/
const CHAPTER_LINE = /^#\s+(.+)$/
const HR_LINE = /^---+\s*$/

/** Inline narrative sigils — preserved in storage, styled in the book view. */
const SIGIL_INLINE =
  /(^|[^A-Za-z0-9_])([@#^&])([A-Za-z][A-Za-z0-9_-]{0,63})/g

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function parseSceneId(body: string | undefined): string | undefined {
  if (!body) return undefined
  for (const part of body.split(',')) {
    const [k, ...rest] = part.split('=')
    if (k?.trim() === 'id') return rest.join('=').trim()
  }
  return undefined
}

/** Split markdown into logical book blocks. */
export function parseBookMarkdown(text: string): BookBlock[] {
  const lines = text.split(/\r?\n/)
  const blocks: BookBlock[] = []
  let afterChapter = false

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const trimmed = line.trim()

    if (!trimmed) continue

    const sceneM = trimmed.match(SCENE_LINE)
    if (sceneM) {
      blocks.push({
        type: 'scene-meta',
        raw: trimmed,
        id: parseSceneId(sceneM[1]),
        line: i
      })
      continue
    }

    const chM = trimmed.match(CHAPTER_LINE)
    if (chM) {
      blocks.push({ type: 'chapter', text: chM[1].trim(), line: i })
      afterChapter = true
      continue
    }

    if (HR_LINE.test(trimmed)) {
      blocks.push({ type: 'break', line: i })
      afterChapter = false
      continue
    }

    blocks.push({
      type: 'paragraph',
      text: trimmed,
      line: i,
      isFirstAfterChapter: afterChapter
    })
    afterChapter = false
  }

  return blocks
}

/** Serialize blocks back to markdown for disk + graph indexing. */
export function blocksToMarkdown(blocks: BookBlock[]): string {
  const out: string[] = []
  for (const b of blocks) {
    switch (b.type) {
      case 'scene-meta':
        out.push(b.raw)
        break
      case 'chapter':
        out.push(`# ${b.text}`)
        break
      case 'break':
        out.push('---')
        break
      case 'paragraph':
        out.push(b.text)
        break
    }
  }
  return out.join('\n\n') + (out.length ? '\n' : '')
}

/** True when a line is only narrative sigils (e.g. "#education #excellence"). */
export function isTagOnlyLine(text: string): boolean {
  const t = text.trim()
  if (!t) return false
  return /^(?:[@#^&][A-Za-z][A-Za-z0-9_-]*(?:\s+|$))+$/.test(t)
}

/** Render inline sigils, markdown formatting, and safe inline HTML. */
export function inlineTagsToHtml(text: string): string {
  let html = escapeHtml(text)

  html = html.replace(/&lt;u&gt;([\s\S]*?)&lt;\/u&gt;/gi, '<u>$1</u>')
  html = html.replace(/\*\*([^*\n]+?)\*\*/g, '<strong>$1</strong>')
  html = html.replace(/(^|[^*])\*([^*\n]+?)\*(?!\*)/g, '$1<em>$2</em>')

  html = html.replace(SIGIL_INLINE, (_m, lead, sigil, name) => {
    const cls =
      sigil === '@'
        ? 'book-tag-char'
        : sigil === '#'
          ? 'book-tag-theme'
          : sigil === '^'
            ? 'book-tag-place'
            : 'book-tag-object'
    const label =
      sigil === '@' ? name : sigil === '#' ? name.replace(/-/g, ' ') : name.replace(/-/g, ' ')
    return `${lead}<span class="${cls}" data-sigil="${sigil}${name}">${label}</span>`
  })
  return html
}

/** Build HTML for the book page from blocks. */
export function blocksToBookHtml(blocks: BookBlock[]): string {
  const parts: string[] = []
  for (const b of blocks) {
    switch (b.type) {
      case 'scene-meta':
        parts.push(`<div class="book-scene-meta" data-scene="${escapeHtml(b.raw)}" hidden></div>`)
        break
      case 'chapter':
        parts.push(`<h1 class="book-chapter" data-line="${b.line}">${escapeHtml(b.text)}</h1>`)
        break
      case 'break':
        parts.push('<hr class="book-scene-break" />')
        break
      case 'paragraph':
        if (isTagOnlyLine(b.text)) {
          parts.push(
            `<div class="book-tag-meta" data-line="${b.line}" data-tags="${escapeHtml(b.text)}" hidden></div>`
          )
          break
        }
        parts.push(
          `<p class="${b.isFirstAfterChapter ? 'book-para-first' : 'book-para'}" data-line="${b.line}">${inlineTagsToHtml(b.text)}</p>`
        )
        break
    }
  }
  return parts.join('\n')
}

/** Extract chapter title from a markdown file (first # heading). */
export function extractChapterTitle(text: string, fallback: string): string {
  for (const line of text.split(/\r?\n/)) {
    const m = line.trim().match(CHAPTER_LINE)
    if (m) return m[1].trim()
  }
  return fallback
}

/** Count words in prose (ignores scene meta lines). */
export function countWords(text: string): number {
  const blocks = parseBookMarkdown(text)
  return blocks
    .filter((b): b is Extract<BookBlock, { type: 'paragraph' }> => b.type === 'paragraph')
    .reduce((n, b) => n + b.text.split(/\s+/).filter(Boolean).length, 0)
}
