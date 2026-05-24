import type { NodeType } from './types'

export interface ParsedTag {
  type: NodeType
  name: string
  line: number
  col: number
  raw: string
  metadata?: Record<string, string>
}

const SIGIL_TO_TYPE: Record<string, NodeType> = {
  '@': 'character',
  '#': 'theme',
  '^': 'location',
  '&': 'object'
}

// Matches @Name, #theme-name, ^location, &object-name. Names: letters, digits, dashes, underscores.
const SIGIL_RE = /(^|[^A-Za-z0-9_])([@#^&])([A-Za-z][A-Za-z0-9_-]{0,63})/g

// ::scene{key=value, key2=value2}
const SCENE_RE = /::scene(?:\{([^}]*)\})?/g

function parseSceneMetadata(body: string | undefined): Record<string, string> {
  if (!body) return {}
  const out: Record<string, string> = {}
  for (const part of body.split(',')) {
    const [k, ...rest] = part.split('=')
    if (!k) continue
    const key = k.trim()
    const val = rest.join('=').trim()
    if (key) out[key] = val
  }
  return out
}

/**
 * Parse all narrative tags out of a Markdown document.
 * Returns positional info suitable for both graph indexing and Monaco semantic highlights.
 */
export function parseTags(text: string): ParsedTag[] {
  const out: ParsedTag[] = []
  const lines = text.split(/\r?\n/)
  for (let li = 0; li < lines.length; li++) {
    const line = lines[li]
    SIGIL_RE.lastIndex = 0
    let m: RegExpExecArray | null
    while ((m = SIGIL_RE.exec(line)) !== null) {
      const lead = m[1] ?? ''
      const sigil = m[2]
      const name = m[3]
      const type = SIGIL_TO_TYPE[sigil]
      if (!type) continue
      const col = (m.index ?? 0) + lead.length
      out.push({
        type,
        name,
        line: li,
        col,
        raw: sigil + name
      })
    }
    SCENE_RE.lastIndex = 0
    while ((m = SCENE_RE.exec(line)) !== null) {
      const metadata = parseSceneMetadata(m[1])
      const name = metadata.id || `scene-${li + 1}`
      out.push({
        type: 'scene',
        name,
        line: li,
        col: m.index ?? 0,
        raw: m[0],
        metadata
      })
    }
  }
  return out
}

/**
 * Stable id used for graph nodes derived from tags. Same name + type collapses to one node.
 */
export function tagNodeId(type: NodeType, name: string): string {
  return `${type}:${name.toLowerCase()}`
}
