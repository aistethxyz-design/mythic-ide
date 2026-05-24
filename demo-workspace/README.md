# Mythic IDE Demo — "The Ravenmoor Manuscript"

Open this folder as a workspace in Mythic IDE to see **Book Mode** in action.

## What you'll see

### Book editor (center)
- Cream paper page with serif typography — write like Google Docs, read like a printed book
- **Drop-cap** on the first paragraph after each chapter (no indent)
- **1.75em indent** on all following paragraphs (classic book style)
- Character names, themes, and places are styled subtly — no `@` or `#` syntax visible while writing

### Book outline (left sidebar → Outline tab)
- Tree view: Book → Chapters → Scenes in reading order
- Click a chapter to open it; click a scene to jump to that line

### AI agents (toolbar or Ctrl+P)
| Agent | What it does |
| --- | --- |
| **Logic** | Checks the *whole book* for contradictions, timeline issues, plot holes |
| **Design** | Analyzes typography, paragraph rhythm, chapter length for print readiness |
| **Continuity** | Checks the current chapter for character attribute contradictions |

### Planted bug for testing
Chapter 1 says @Aria has **brown eyes**. Chapter 2 says she has **blue eyes**.
Run **Logic** or **Continuity** — you'll get an inline warning on the conflicting line.

## Quick start

```bash
npm run dev
```

In the app: **Open demo workspace** → select this `demo-workspace` folder → open `01-the-arrival.md`.
