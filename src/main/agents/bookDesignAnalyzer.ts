import { parseBookMarkdown, countWords } from '@shared/bookFormat'
import type { Diagnostic } from '@shared/types'
import { replaceDiagnostics } from '../services/diagnostics'
import { callOpenAiJson } from '../services/llm'

const SOURCE = 'book-design-analyzer'

interface LlmDiag {
  line?: number
  severity?: Diagnostic['severity']
  message: string
  fixSuggestion?: string
}

interface DesignReport {
  typography: string[]
  structure: string[]
  pacing: string[]
  recommendations: string[]
}

function structuralDesignCheck(
  filePath: string,
  text: string
): Omit<Diagnostic, 'id' | 'createdAt' | 'filePath'>[] {
  const blocks = parseBookMarkdown(text)
  const out: Omit<Diagnostic, 'id' | 'createdAt' | 'filePath'>[] = []
  const paragraphs = blocks.filter((b) => b.type === 'paragraph')
  const chapters = blocks.filter((b) => b.type === 'chapter')
  const words = countWords(text)

  if (chapters.length === 0) {
    out.push({
      line: 0,
      col: 0,
      severity: 'info',
      source: SOURCE,
      message: 'No chapter heading found. Add a chapter title at the top (shown as a book chapter, not markdown).',
      fixSuggestion: 'Start the file with a chapter title line.'
    })
  }

  for (const p of paragraphs) {
    const wc = p.text.split(/\s+/).filter(Boolean).length
    if (wc > 180) {
      out.push({
        line: p.line,
        col: 0,
        severity: 'warning',
        source: SOURCE,
        message: `Paragraph is ${wc} words — long for print. Consider breaking for readability and classic book rhythm.`,
        fixSuggestion: 'Split into two paragraphs at a natural pause.'
      })
    }
    if (wc > 0 && wc < 8 && !p.text.includes('"')) {
      out.push({
        line: p.line,
        col: 0,
        severity: 'hint',
        source: SOURCE,
        message: 'Very short paragraph — may feel abrupt in a typeset book unless used for emphasis.',
        fixSuggestion: 'Merge with adjacent paragraph or expand with sensory detail.'
      })
    }
  }

  if (words > 0 && words < 400) {
    out.push({
      line: 0,
      col: 0,
      severity: 'info',
      source: SOURCE,
      message: `Chapter is only ${words} words — typical fiction chapters run 2,000–5,000 words.`,
      fixSuggestion: 'Expand scenes or combine with adjacent chapter.'
    })
  }

  // Check paragraph indent rhythm: first para after chapter should not be over-indented visually.
  let prevWasChapter = false
  for (const b of blocks) {
    if (b.type === 'chapter') prevWasChapter = true
    if (b.type === 'paragraph' && prevWasChapter && b.isFirstAfterChapter === false) {
      out.push({
        line: b.line,
        col: 0,
        severity: 'hint',
        source: SOURCE,
        message: 'First paragraph after a chapter should use drop-cap style (no indent). Re-save to fix formatting.',
        fixSuggestion: 'Ensure the first paragraph follows the chapter heading directly.'
      })
      break
    }
    if (b.type === 'paragraph') prevWasChapter = false
  }

  return out
}

export async function runBookDesignAnalyzer(filePath: string, text: string): Promise<{
  diagnostics: Diagnostic[]
  report: DesignReport
  source: 'llm' | 'structural'
  ranAt: number
}> {
  const structural = structuralDesignCheck(filePath, text)
  const blocks = parseBookMarkdown(text)
  const paragraphs = blocks.filter((b) => b.type === 'paragraph')

  const avgParaLen =
    paragraphs.length > 0
      ? paragraphs.reduce((s, p) => s + p.text.split(/\s+/).length, 0) / paragraphs.length
      : 0

  const report: DesignReport = {
    typography: [
      `Average paragraph length: ${Math.round(avgParaLen)} words`,
      'First paragraph uses drop-cap (no indent); following paragraphs use 1.75em indent',
      'Serif body (Source Serif 4), centered chapter titles with rule'
    ],
    structure: [
      `${blocks.filter((b) => b.type === 'chapter').length} chapter heading(s)`,
      `${blocks.filter((b) => b.type === 'scene-meta').length} scene marker(s)`,
      `${paragraphs.length} body paragraph(s)`
    ],
    pacing: [],
    recommendations: []
  }

  const llm = await callOpenAiJson<{ diagnostics?: LlmDiag[]; report?: Partial<DesignReport> }>(
    `You are the Book Design Analyzer for a narrative IDE.
Analyze manuscript typography, chapter structure, paragraph rhythm, scene breaks, and print-readiness.
Return JSON: {"diagnostics":[{"line":N,"severity":"hint|info|warning","message":"...","fixSuggestion":"..."}],"report":{"pacing":["..."],"recommendations":["..."]}}
Line numbers are 0-based paragraph indices if possible. Focus on book design, not plot.`,
    { manuscript: text.slice(0, 12000), stats: { avgParaLen, wordCount: countWords(text) } }
  )

  const llmDiags = (llm.data?.diagnostics ?? []).map((d) => ({
    line: d.line ?? 0,
    col: 0,
    severity: d.severity ?? ('info' as const),
    source: SOURCE,
    message: d.message,
    fixSuggestion: d.fixSuggestion
  }))

  if (llm.data?.report?.pacing) report.pacing = llm.data.report.pacing
  if (llm.data?.report?.recommendations) report.recommendations = llm.data.report.recommendations

  const combined = [...structural, ...llmDiags]
  const saved = replaceDiagnostics(filePath, SOURCE, combined)
  return {
    diagnostics: saved,
    report,
    source: llm.source === 'llm' ? 'llm' : 'structural',
    ranAt: Date.now()
  }
}
