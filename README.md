# Mythic IDE

> An Operating System for Narrative Intelligence.

A professional narrative development environment that models stories as interconnected cognitive systems rather than static documents.

## Status

**v0.1 MVP** - Monaco-based editor, local-first persistence, narrative graph model, and a Continuity Inspector AI agent. The architecture leaves seams for the remaining subsystems (story physics, reader simulation, world simulation, collaboration, print, plugins, NQL, idea mapping).

## Stack

- Electron + Vite + React 18 + TypeScript
- Monaco Editor (offline, bundled)
- SQLite via `better-sqlite3`
- Tailwind CSS, Zustand, `cmdk`
- Pluggable AI provider (OpenAI / Anthropic / local)

## Getting started

```bash
npm install
npm run dev
```

If `better-sqlite3` fails to load against the Electron ABI:

```bash
npm run rebuild
```

## Workspace format

A Mythic workspace is just a folder. Mythic creates a sidecar `.mythic/` directory:

```
my-novel/
  chapter-01.md
  chapter-02.md
  .mythic/
    mythic.db        # graph, snapshots, diagnostics
    settings.json    # workspace-local settings
```

Your prose stays as plain Markdown on disk. The graph is a derived index.

## Narrative syntax

Inline tags inside any `.md` file:

| Tag | Meaning |
| --- | --- |
| `@Aria` | Character reference (auto-created on first sight) |
| `#betrayal` | Theme tag |
| `^manor` | Location |
| `::scene{id=opening, time=day-1}` | Scene marker |
| `&sword-of-ash` | Object / artifact |

## Scripts

- `npm run dev` - hot-reloading dev build
- `npm run build` - production build
- `npm run typecheck` - TS check (main + renderer)
- `npm run dist` - packaged installers
- `npm run rebuild` - rebuild native modules for Electron
