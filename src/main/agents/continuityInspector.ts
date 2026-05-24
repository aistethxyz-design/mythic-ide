import { readFile } from 'node:fs/promises'
import { parseTags, tagNodeId } from '@shared/tags'
import type { Diagnostic } from '@shared/types'
import { getDb } from '../services/db'
import { replaceDiagnostics } from '../services/diagnostics'
import { getApiKey, getSettings } from '../services/settings'

const SOURCE = 'continuity-inspector'

interface AttrRow {
  id: string
  character_id: string
  attribute: string
  value: string
  file_path: string
  line: number
}

interface RunResult {
  diagnostics: Diagnostic[]
  source: 'llm' | 'structural'
  ranAt: number
}

/**
 * Structural fallback: works fully offline. Looks for character attributes that
 * contradict prior recordings (e.g. eye color flipping between scenes). Cheap,
 * deterministic, and useful even when no LLM key is configured.
 */
function structuralCheck(filePath: string): Omit<Diagnostic, 'id' | 'createdAt' | 'filePath'>[] {
  const db = getDb()
  const out: Omit<Diagnostic, 'id' | 'createdAt' | 'filePath'>[] = []

  // Group attributes by (character_id, attribute). If multiple distinct values exist
  // and the current file is among them, flag each occurrence in the current file
  // that disagrees with the earliest-recorded value.
  const rows = db
    .prepare('SELECT * FROM character_attributes ORDER BY recorded_at ASC')
    .all() as AttrRow[]

  const earliest = new Map<string, AttrRow>()
  for (const r of rows) {
    const key = `${r.character_id}::${r.attribute}`
    if (!earliest.has(key)) earliest.set(key, r)
  }

  for (const r of rows) {
    if (r.file_path !== filePath) continue
    const key = `${r.character_id}::${r.attribute}`
    const first = earliest.get(key)
    if (!first) continue
    if (first.value !== r.value && first.id !== r.id) {
      out.push({
        line: r.line,
        col: 0,
        severity: 'warning',
        source: SOURCE,
        message: `Continuity: ${r.attribute.replace('-', ' ')} of this character was previously "${first.value}" (${first.file_path}:${first.line + 1}), now "${r.value}".`,
        fixSuggestion: `Reconcile ${r.attribute} or add an in-story explanation.`
      })
    }
  }

  return out
}

interface LlmDiag {
  line: number
  col?: number
  severity?: Diagnostic['severity']
  message: string
  fixSuggestion?: string
}

async function llmCheck(
  filePath: string,
  text: string
): Promise<Omit<Diagnostic, 'id' | 'createdAt' | 'filePath'>[] | null> {
  const settings = await getSettings()
  if (settings.aiProvider === 'none') return null
  const key = await getApiKey(settings.aiProvider)
  if (!key) return null

  const tags = parseTags(text)
  const charNames = Array.from(new Set(tags.filter((t) => t.type === 'character').map((t) => t.name)))

  const db = getDb()
  const priorAttrs = db
    .prepare(
      `SELECT n.name as character, ca.attribute, ca.value, ca.file_path, ca.line
       FROM character_attributes ca JOIN nodes n ON n.id = ca.character_id
       WHERE ca.file_path != ?
       ORDER BY ca.recorded_at ASC LIMIT 200`
    )
    .all(filePath) as Array<{
    character: string
    attribute: string
    value: string
    file_path: string
    line: number
  }>

  const numbered = text
    .split(/\r?\n/)
    .map((l, i) => `${(i + 1).toString().padStart(4, ' ')}: ${l}`)
    .join('\n')

  const system = `You are the Continuity Inspector for a narrative IDE.
Examine the SCENE for: timeline inconsistencies, character contradictions (appearance, motivation, knowledge),
broken setups/payoffs, and implausible character behavior.
Return STRICT JSON: {"diagnostics":[{"line":N,"col":C,"severity":"warning|error|info","message":"...","fixSuggestion":"..."}]}
Line numbers are 1-based and match the SCENE listing. Be concise. Only flag real issues.
If nothing is wrong, return {"diagnostics":[]}.`

  const userPayload = {
    knownCharacters: charNames,
    priorCharacterAttributes: priorAttrs,
    scene: numbered
  }

  try {
    const body = {
      model: settings.aiModel || 'gpt-4o-mini',
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: JSON.stringify(userPayload) }
      ],
      temperature: 0.2
    }
    const url =
      settings.aiProvider === 'openai'
        ? 'https://api.openai.com/v1/chat/completions'
        : 'https://api.anthropic.com/v1/messages' // placeholder; full Anthropic adapter not in v0.1

    if (settings.aiProvider !== 'openai') {
      // v0.1 only ships OpenAI-compatible adapter. Other providers fall through to structural.
      return null
    }

    const r = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`
      },
      body: JSON.stringify(body)
    })
    if (!r.ok) {
      console.error('[continuity] LLM call failed', r.status, await r.text())
      return null
    }
    const data = (await r.json()) as {
      choices?: Array<{ message?: { content?: string } }>
    }
    const content = data.choices?.[0]?.message?.content
    if (!content) return null
    const parsed = JSON.parse(content) as { diagnostics?: LlmDiag[] }
    const diags = parsed.diagnostics ?? []
    return diags.map((d) => ({
      line: Math.max(0, (d.line ?? 1) - 1),
      col: Math.max(0, d.col ?? 0),
      severity: d.severity ?? 'warning',
      source: SOURCE,
      message: d.message,
      fixSuggestion: d.fixSuggestion
    }))
  } catch (e) {
    console.error('[continuity] LLM error', e)
    return null
  }
}

export async function runContinuityInspector(filePath: string): Promise<RunResult> {
  const text = await readFile(filePath, 'utf-8')
  // Always do structural first so we surface something fast.
  const structural = structuralCheck(filePath)
  const llm = await llmCheck(filePath, text)
  const combined = llm ? [...structural, ...llm] : structural
  // Deduplicate by line+message.
  const seen = new Set<string>()
  const deduped = combined.filter((d) => {
    const key = `${d.line}:${d.message}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  const saved = replaceDiagnostics(filePath, SOURCE, deduped)
  // Also surface a soft hint for any unresolved foreshadowing tag (very simple heuristic).
  // Reserved for future expansion - touching the seam now.
  void tagNodeId
  return { diagnostics: saved, source: llm ? 'llm' : 'structural', ranAt: Date.now() }
}
