import { useCallback, useEffect, useRef } from 'react'
import Editor, { type OnMount } from '@monaco-editor/react'
import type * as Monaco from 'monaco-editor'
import { ensureMythicMonaco, MYTHIC_LANG, MYTHIC_THEME } from './monacoSetup'
import { useMythicStore } from '../state/store'
import type { Diagnostic } from '@shared/types'

const EMPTY_DIAGS: Diagnostic[] = []

interface Props {
  path: string
  value: string
}

function severityToMarker(sev: Diagnostic['severity'], monaco: typeof Monaco): Monaco.MarkerSeverity {
  switch (sev) {
    case 'error':
      return monaco.MarkerSeverity.Error
    case 'warning':
      return monaco.MarkerSeverity.Warning
    case 'info':
      return monaco.MarkerSeverity.Info
    case 'hint':
      return monaco.MarkerSeverity.Hint
  }
}

export function MythicEditor({ path, value }: Props): JSX.Element {
  const updateContent = useMythicStore((s) => s.updateContent)
  const diagnostics = useMythicStore((s) => s.diagnostics[path] ?? EMPTY_DIAGS)
  const monacoRef = useRef<typeof Monaco | null>(null)
  const editorRef = useRef<Monaco.editor.IStandaloneCodeEditor | null>(null)

  const handleMount: OnMount = useCallback((editor, monaco) => {
    ensureMythicMonaco(monaco)
    monacoRef.current = monaco
    editorRef.current = editor
    monaco.editor.setTheme(MYTHIC_THEME)
    const model = editor.getModel()
    if (model) monaco.editor.setModelLanguage(model, MYTHIC_LANG)
    editor.updateOptions({
      fontSize: 15,
      lineHeight: 24,
      fontFamily: '"JetBrains Mono", "Fira Code", Consolas, monospace',
      minimap: { enabled: true, scale: 1 },
      wordWrap: 'on',
      smoothScrolling: true,
      cursorBlinking: 'smooth',
      cursorSmoothCaretAnimation: 'on',
      renderLineHighlight: 'all',
      scrollBeyondLastLine: false,
      padding: { top: 16, bottom: 200 },
      multiCursorModifier: 'ctrlCmd',
      bracketPairColorization: { enabled: true }
    })
  }, [])

  // Listen for "reveal" requests from the graph/diagnostics panels.
  useEffect(() => {
    function handler(e: Event): void {
      const detail = (e as CustomEvent).detail as {
        path: string
        line: number
        col: number
      }
      if (detail.path !== path) return
      const editor = editorRef.current
      if (!editor) return
      const lineNumber = detail.line + 1
      const column = detail.col + 1
      editor.revealPositionInCenter({ lineNumber, column })
      editor.setPosition({ lineNumber, column })
      editor.focus()
    }
    window.addEventListener('mythic:reveal', handler)
    return () => window.removeEventListener('mythic:reveal', handler)
  }, [path])

  // Push diagnostics into Monaco as markers whenever they change.
  useEffect(() => {
    const monaco = monacoRef.current
    const editor = editorRef.current
    if (!monaco || !editor) return
    const model = editor.getModel()
    if (!model) return
    const markers: Monaco.editor.IMarkerData[] = diagnostics.map((d) => ({
      severity: severityToMarker(d.severity, monaco),
      startLineNumber: d.line + 1,
      startColumn: d.col + 1,
      endLineNumber: (d.endLine ?? d.line) + 1,
      endColumn: (d.endCol ?? d.col + 80) + 1,
      message: d.fixSuggestion ? `${d.message}\n\nSuggestion: ${d.fixSuggestion}` : d.message,
      source: d.source
    }))
    monaco.editor.setModelMarkers(model, 'mythic', markers)
  }, [diagnostics])

  return (
    <Editor
      height="100%"
      width="100%"
      theme={MYTHIC_THEME}
      language={MYTHIC_LANG}
      value={value}
      path={path}
      onChange={(v) => updateContent(path, v ?? '')}
      onMount={handleMount}
      options={{ automaticLayout: true }}
    />
  )
}
