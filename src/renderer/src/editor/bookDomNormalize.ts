/** Clean up browser contenteditable output before markdown conversion. */

function isMetaEl(el: HTMLElement): boolean {
  return el.classList.contains('book-scene-meta') || el.classList.contains('book-tag-meta')
}

function plainText(el: HTMLElement): string {
  return (el.textContent ?? '').replace(/\u00a0/g, ' ').trim()
}

function ensureParagraphClass(p: HTMLParagraphElement, first: boolean): void {
  p.className = first ? 'book-para-first' : 'book-para'
}

/** Flatten nested paragraphs the custom Enter handler may have created. */
function unwrapNestedParagraphs(root: HTMLElement): void {
  let nested = root.querySelector('p > p, p > div')
  while (nested) {
    const inner = nested as HTMLElement
    const outer = inner.parentElement
    if (!outer) break
    outer.parentNode?.insertBefore(inner, outer.nextSibling)
    if (!plainText(outer)) outer.remove()
    nested = root.querySelector('p > p, p > div')
  }
}

/** Turn contenteditable divs into book paragraphs. */
function divsToParagraphs(root: HTMLElement): void {
  const divs = Array.from(root.querySelectorAll<HTMLElement>('div')).filter((d) => !isMetaEl(d))
  for (const div of divs) {
    const p = document.createElement('p')
    p.className = div.classList.contains('book-para-first')
      ? 'book-para-first'
      : div.classList.contains('book-para')
        ? 'book-para'
        : 'book-para'
    while (div.firstChild) p.appendChild(div.firstChild)
    div.replaceWith(p)
  }
}

/** Wrap stray root-level text nodes in a paragraph. */
function wrapStrayText(root: HTMLElement): void {
  const nodes = Array.from(root.childNodes)
  let buffer: Text[] = []

  const flush = (): void => {
    if (buffer.length === 0) return
    const p = document.createElement('p')
    p.className = 'book-para'
    root.insertBefore(p, buffer[0])
    for (const t of buffer) p.appendChild(t)
    buffer = []
  }

  for (const node of nodes) {
    if (node.nodeType === Node.TEXT_NODE && (node.textContent ?? '').trim()) {
      buffer.push(node as Text)
    } else {
      flush()
    }
  }
  flush()
}

/** Remove empty paragraphs unless they hold the caret. */
function removeEmptyParagraphs(root: HTMLElement): void {
  const sel = window.getSelection()
  const active = sel?.anchorNode ?? null

  for (const p of Array.from(root.querySelectorAll<HTMLElement>('p'))) {
    if (p.contains(active)) continue
    if (!plainText(p)) p.remove()
  }
}

/** Assign book-para / book-para-first classes in order. */
function assignParagraphClasses(root: HTMLElement): void {
  let seenContent = false
  for (const node of Array.from(root.childNodes)) {
    if (node.nodeType !== Node.ELEMENT_NODE) continue
    const el = node as HTMLElement
    if (el.tagName !== 'P') continue
    ensureParagraphClass(el as HTMLParagraphElement, !seenContent)
    if (plainText(el)) seenContent = true
  }
}

export function normalizeEditablePane(root: HTMLElement): void {
  unwrapNestedParagraphs(root)
  divsToParagraphs(root)
  wrapStrayText(root)
  unwrapNestedParagraphs(root)
  removeEmptyParagraphs(root)
  assignParagraphClasses(root)
}
