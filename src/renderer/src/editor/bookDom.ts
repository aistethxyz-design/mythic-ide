import {
  blocksToMarkdown,
  type BookBlock
} from '@shared/bookFormat'

function stripTagsFromPlain(text: string): string {
  return text.replace(/[@#^&]([A-Za-z][A-Za-z0-9_-]*)/g, (_m, name: string) =>
    name.replace(/-/g, ' ')
  )
}

function inlineNodeToMarkdown(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent ?? ''
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return ''
  const el = node as HTMLElement
  if (el.tagName === 'BR') return ''

  const sigil = el.getAttribute('data-sigil')
  if (sigil) return sigil

  const inner = Array.from(el.childNodes).map(inlineNodeToMarkdown).join('')

  switch (el.tagName) {
    case 'STRONG':
    case 'B':
      return inner ? `**${inner}**` : ''
    case 'EM':
    case 'I':
      return inner ? `*${inner}*` : ''
    case 'U':
      return inner ? `<u>${inner}</u>` : ''
    case 'SPAN': {
      const style = el.style
      const weight = (style.fontWeight || '').toLowerCase()
      const isBold = weight === 'bold' || /^[6-9]00$/.test(weight)
      const isItalic = (style.fontStyle || '').toLowerCase() === 'italic'
      const isUnder = (style.textDecoration || '').toLowerCase().includes('underline')
      let out = inner
      if (isBold) out = `**${out}**`
      if (isItalic) out = `*${out}*`
      if (isUnder) out = `<u>${out}</u>`
      return out
    }
    default:
      return inner
  }
}

function paragraphElToPlain(el: HTMLElement): string {
  const text = Array.from(el.childNodes).map(inlineNodeToMarkdown).join('')
  return text.replace(/\u00a0/g, ' ').replace(/[ \t]+\n/g, '\n').trim()
}

function isParagraphLike(el: HTMLElement): boolean {
  if (el.classList.contains('book-scene-meta') || el.classList.contains('book-tag-meta')) {
    return false
  }
  return el.tagName === 'P' || el.tagName === 'DIV'
}

/** Walk contenteditable DOM and rebuild markdown for disk storage. */
export function domToMarkdown(root: HTMLElement): string {
  const blocks: BookBlock[] = []
  let line = 0
  let afterChapter = false

  for (const node of Array.from(root.childNodes)) {
    if (node.nodeType !== Node.ELEMENT_NODE) continue
    const el = node as HTMLElement

    if (el.classList.contains('book-scene-meta')) {
      const raw = el.getAttribute('data-scene') ?? el.textContent ?? ''
      if (raw.trim()) blocks.push({ type: 'scene-meta', raw: raw.trim(), line: line++ })
      continue
    }

    if (el.classList.contains('book-tag-meta')) {
      const tags = el.getAttribute('data-tags') ?? el.textContent ?? ''
      if (tags.trim()) {
        blocks.push({
          type: 'paragraph',
          text: tags.trim(),
          line: parseInt(el.getAttribute('data-line') ?? String(line), 10) || line,
          isFirstAfterChapter: false
        })
      }
      line++
      continue
    }

    if (el.tagName === 'H1' && el.classList.contains('book-chapter')) {
      blocks.push({
        type: 'chapter',
        text: stripTagsFromPlain(el.textContent ?? ''),
        line: line++
      })
      afterChapter = true
      continue
    }

    if (el.tagName === 'HR') {
      blocks.push({ type: 'break', line: line++ })
      afterChapter = false
      continue
    }

    if (isParagraphLike(el)) {
      const text = paragraphElToPlain(el)
      if (!text.trim()) continue
      blocks.push({
        type: 'paragraph',
        text,
        line: parseInt(el.getAttribute('data-line') ?? String(line), 10) || line,
        isFirstAfterChapter: afterChapter
      })
      afterChapter = false
      line++
    }
  }

  return blocksToMarkdown(blocks)
}
