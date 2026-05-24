import { readdir, readFile } from 'node:fs/promises'
import { join, basename } from 'node:path'
import { parseBookMarkdown, extractChapterTitle, countWords } from '@shared/bookFormat'
import { parseTags } from '@shared/tags'
import { getCurrentWorkspace } from './workspace'

export interface OutlineScene {
  id: string
  label: string
  line: number
  mood?: string
}

export interface OutlineChapter {
  id: string
  order: number
  title: string
  filePath: string
  wordCount: number
  scenes: OutlineScene[]
}

export interface BookOutline {
  title: string
  totalWords: number
  chapters: OutlineChapter[]
}

async function listMarkdownFiles(root: string): Promise<string[]> {
  const entries = await readdir(root, { withFileTypes: true })
  const files: string[] = []
  for (const e of entries) {
    if (e.name.startsWith('.') || e.name === 'node_modules') continue
    const full = join(root, e.name)
    if (e.isFile() && (e.name.endsWith('.md') || e.name.endsWith('.markdown'))) {
      if (e.name.toLowerCase() !== 'readme.md') files.push(full)
    }
  }
  return files.sort((a, b) => basename(a).localeCompare(basename(b), undefined, { numeric: true }))
}

export async function buildBookOutline(): Promise<BookOutline | null> {
  const ws = getCurrentWorkspace()
  if (!ws) return null

  const files = await listMarkdownFiles(ws.root)
  const chapters: OutlineChapter[] = []
  let totalWords = 0

  for (let i = 0; i < files.length; i++) {
    const filePath = files[i]
    const text = await readFile(filePath, 'utf-8')
    const blocks = parseBookMarkdown(text)
    const tags = parseTags(text)
    const words = countWords(text)
    totalWords += words

    const scenes: OutlineScene[] = []
    for (const b of blocks) {
      if (b.type === 'scene-meta') {
        scenes.push({
          id: b.id ?? `scene-${b.line}`,
          label: b.id ? b.id.replace(/-/g, ' ') : `Scene ${scenes.length + 1}`,
          line: b.line,
          mood: b.id
        })
      }
    }

    // Fallback scene from first paragraph if no ::scene tag.
    if (scenes.length === 0) {
      const firstPara = blocks.find((b) => b.type === 'paragraph')
      if (firstPara) {
        scenes.push({
          id: `scene-${i}`,
          label: 'Opening',
          line: firstPara.line
        })
      }
    }

    chapters.push({
      id: `chapter-${i}`,
      order: i + 1,
      title: extractChapterTitle(text, basename(filePath, '.md').replace(/-/g, ' ')),
      filePath,
      wordCount: words,
      scenes
    })
  }

  return {
    title: ws.name,
    totalWords,
    chapters
  }
}

export async function readAllManuscriptText(): Promise<
  Array<{ path: string; title: string; text: string }>
> {
  const ws = getCurrentWorkspace()
  if (!ws) return []
  const files = await listMarkdownFiles(ws.root)
  const out: Array<{ path: string; title: string; text: string }> = []
  for (const filePath of files) {
    const text = await readFile(filePath, 'utf-8')
    out.push({
      path: filePath,
      title: extractChapterTitle(text, basename(filePath)),
      text
    })
  }
  return out
}
