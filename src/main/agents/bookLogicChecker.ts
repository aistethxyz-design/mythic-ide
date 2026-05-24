import { parseTags } from '@shared/tags'
import type { Diagnostic } from '@shared/types'
import { readAllManuscriptText } from '../services/bookStructure'
import { tryGetDb } from '../services/db'
import { replaceDiagnostics } from '../services/diagnostics'
import { callOpenAiJson } from '../services/llm'

const SOURCE = 'book-logic-checker'

interface AttrRow {
  character_id: string
  attribute: string
  value: string
  file_path: string
  line: number
}

interface LlmDiag {
  filePath?: string
  line?: number
  severity?: Diagnostic['severity']
  message: string
  fixSuggestion?: string
}

function logicIssuesForFile(filePath: string): Omit<Diagnostic, 'id' | 'createdAt' | 'filePath'>[] {
  const db = tryGetDb()
  if (!db) return []
  const out: Omit<Diagnostic, 'id' | 'createdAt' | 'filePath'>[] = []

  const rows = db
    .prepare('SELECT * FROM character_attributes WHERE file_path = ?')
    .all(filePath) as AttrRow[]

  const earliest = new Map<string, AttrRow>()
  for (const r of db
    .prepare('SELECT * FROM character_attributes ORDER BY recorded_at ASC')
    .all() as AttrRow[]) {
    const key = `${r.character_id}::${r.attribute}`
    if (!earliest.has(key)) earliest.set(key, r)
  }

  for (const r of rows) {
    const key = `${r.character_id}::${r.attribute}`
    const first = earliest.get(key)
    if (!first) continue
    if (first.file_path === r.file_path && first.line === r.line) continue
    if (first.value !== r.value) {
      out.push({
        line: r.line,
        col: 0,
        severity: 'error',
        source: SOURCE,
        message: `Logic contradiction: "${r.attribute.replace('-', ' ')}" was "${first.value}" (${first.file_path.split(/[/\\]/).pop()}:${first.line + 1}) but is now "${r.value}".`,
        fixSuggestion: 'Reconcile across chapters or explain the change in-story.'
      })
    }
  }
  return out
}

export async function runBookLogicChecker(): Promise<{
  diagnostics: Diagnostic[]
  source: 'llm' | 'structural'
  ranAt: number
  summary: string
}> {
  const manuscripts = await readAllManuscriptText()
  if (manuscripts.length === 0) {
    return {
      diagnostics: [],
      source: 'structural',
      ranAt: Date.now(),
      summary: 'No manuscript chapters found in workspace.'
    }
  }

  const allChars = new Set<string>()
  const timelineHints: string[] = []
  for (const m of manuscripts) {
    for (const t of parseTags(m.text)) {
      if (t.type === 'character') allChars.add(t.name)
      if (t.type === 'scene' && t.metadata?.time) {
        timelineHints.push(`${m.title}: ${t.metadata.time}`)
      }
    }
  }

  const llm = await callOpenAiJson<{ diagnostics?: LlmDiag[]; summary?: string }>(
    `You are the Book Logic Checker for a narrative IDE.
Analyze the ENTIRE manuscript for logical consistency: timeline, character knowledge, cause-and-effect, geography, contradictions, impossible events, unresolved setups.
Return JSON: {"summary":"one paragraph","diagnostics":[{"filePath":"exact path from input","line":N,"severity":"error|warning|info","message":"...","fixSuggestion":"..."}]}`,
    {
      characters: Array.from(allChars),
      timelineHints,
      chapters: manuscripts.map((m) => ({
        filePath: m.path,
        title: m.title,
        excerpt: m.text.slice(0, 6000)
      }))
    }
  )

  const allSaved: Diagnostic[] = []
  for (const m of manuscripts) {
    const structural = logicIssuesForFile(m.path)
    const llmForFile = (llm.data?.diagnostics ?? [])
      .filter((d) => !d.filePath || d.filePath === m.path)
      .map((d) => ({
        line: d.line ?? 0,
        col: 0,
        severity: d.severity ?? ('warning' as const),
        source: SOURCE,
        message: d.message,
        fixSuggestion: d.fixSuggestion
      }))
    const saved = replaceDiagnostics(m.path, SOURCE, [...structural, ...llmForFile])
    allSaved.push(...saved)
  }

  return {
    diagnostics: allSaved,
    source: llm.source === 'llm' ? 'llm' : 'structural',
    ranAt: Date.now(),
    summary:
      llm.data?.summary ??
      `Checked ${manuscripts.length} chapter(s). Found ${allSaved.length} logic issue(s).`
  }
}
