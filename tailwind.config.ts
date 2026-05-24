import type { Config } from 'tailwindcss'

export default {
  content: ['./src/renderer/index.html', './src/renderer/src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        bg: {
          DEFAULT: '#0d1117',
          subtle: '#161b22',
          panel: '#0a0e14',
          hover: '#1c2128'
        },
        border: {
          DEFAULT: '#30363d',
          subtle: '#21262d'
        },
        fg: {
          DEFAULT: '#e6edf3',
          muted: '#7d8590',
          subtle: '#484f58'
        },
        accent: {
          DEFAULT: '#7c3aed',
          hover: '#8b5cf6',
          subtle: '#5b21b6'
        },
        danger: '#f85149',
        warning: '#d29922',
        success: '#3fb950'
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', '"Fira Code"', 'Consolas', 'monospace'],
        serif: ['"Source Serif 4"', 'Georgia', 'serif']
      }
    }
  },
  plugins: []
} satisfies Config
