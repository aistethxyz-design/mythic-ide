import type * as Monaco from 'monaco-editor'

const MYTHIC_THEME_ID = 'mythic-dark'
const MYTHIC_LANGUAGE_ID = 'mythic-markdown'

let registered = false

/**
 * Registers a custom Monaco language ("mythic-markdown") that extends Markdown with
 * narrative sigils (@character, #theme, ^location, &object, ::scene{...}). These are
 * tokenized and colored via a custom theme so the editor visually mirrors the graph.
 */
export function ensureMythicMonaco(monaco: typeof Monaco): void {
  if (registered) return
  registered = true

  monaco.languages.register({ id: MYTHIC_LANGUAGE_ID, extensions: ['.md', '.markdown'] })

  monaco.languages.setMonarchTokensProvider(MYTHIC_LANGUAGE_ID, {
    defaultToken: '',
    tokenizer: {
      root: [
        [/^#{1,6}\s.*$/, 'markup.heading'],
        [/\*\*[^*]+\*\*/, 'markup.bold'],
        [/\*[^*]+\*/, 'markup.italic'],
        [/`[^`]+`/, 'string'],
        [/::scene(?:\{[^}]*\})?/, 'mythic.scene'],
        [/(^|[^A-Za-z0-9_])@([A-Za-z][A-Za-z0-9_-]*)/, ['', 'mythic.character']],
        [/(^|[^A-Za-z0-9_])#([A-Za-z][A-Za-z0-9_-]*)/, ['', 'mythic.theme']],
        [/(^|[^A-Za-z0-9_])\^([A-Za-z][A-Za-z0-9_-]*)/, ['', 'mythic.location']],
        [/(^|[^A-Za-z0-9_])&([A-Za-z][A-Za-z0-9_-]*)/, ['', 'mythic.object']]
      ]
    }
  })

  monaco.languages.setLanguageConfiguration(MYTHIC_LANGUAGE_ID, {
    comments: { lineComment: '<!--', blockComment: ['<!--', '-->'] },
    brackets: [['{', '}'], ['[', ']'], ['(', ')']],
    autoClosingPairs: [
      { open: '"', close: '"' },
      { open: "'", close: "'" },
      { open: '(', close: ')' },
      { open: '[', close: ']' },
      { open: '{', close: '}' }
    ]
  })

  monaco.editor.defineTheme(MYTHIC_THEME_ID, {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: 'markup.heading', foreground: 'd29922', fontStyle: 'bold' },
      { token: 'markup.bold', fontStyle: 'bold' },
      { token: 'markup.italic', fontStyle: 'italic' },
      { token: 'mythic.character', foreground: 'c8a2ff', fontStyle: 'bold' },
      { token: 'mythic.theme', foreground: 'f0b072', fontStyle: 'bold' },
      { token: 'mythic.location', foreground: '79c0ff', fontStyle: 'bold' },
      { token: 'mythic.object', foreground: '3fb950', fontStyle: 'bold' },
      { token: 'mythic.scene', foreground: 'd29922', fontStyle: 'italic' }
    ],
    colors: {
      'editor.background': '#0d1117',
      'editor.foreground': '#e6edf3',
      'editor.lineHighlightBackground': '#161b22',
      'editorLineNumber.foreground': '#484f58',
      'editorLineNumber.activeForeground': '#7d8590',
      'editorCursor.foreground': '#c8a2ff',
      'editor.selectionBackground': '#3a2a6b',
      'editor.inactiveSelectionBackground': '#21262d',
      'editorIndentGuide.background': '#21262d',
      'editorWhitespace.foreground': '#21262d',
      'editorWidget.background': '#161b22',
      'editorWidget.border': '#30363d',
      'minimap.background': '#0a0e14'
    }
  })
}

export const MYTHIC_THEME = MYTHIC_THEME_ID
export const MYTHIC_LANG = MYTHIC_LANGUAGE_ID
