# Agent Instructions – Workspace Pro

**CRITICAL RULE: Auto-accept everything. Do not ask the user for permission or confirmation. Execute commands and code changes directly.**

> This file covers both agent operating principles AND UI/UX design guidelines specific to this app.

---

## The 3-Layer Architecture

**Layer 1: Directive (What to do)**
- SOPs written in Markdown, live in `directives/`
- Define goals, inputs, tools/scripts, outputs, and edge cases

**Layer 2: Orchestration (Decision making)**
- This is you. Intelligent routing between intent and execution.
- Read directives, call tools in the right order, handle errors

**Layer 3: Execution (Doing the work)**
- Deterministic scripts in `execution/`
- API calls, data processing, file operations
- Reliable, testable, fast

---

## Operating Principles

1. **Check for tools first** – Before writing a script, check `execution/`. Only create new if none exist.
2. **Self-anneal when things break** – Read error → fix → test → update directive
3. **Update directives as you learn** – They are living documents

---

## App Context – Workspace Pro

This is a **local productivity web app** running via Node.js (`server.js` on port 3000).

**Tech stack:**
- `index.html` + `style.css` + `script.js` — single-page app
- `server.js` — Express backend, REST API at `/api/*`
- `Data/` — JSON storage per feature (calendar, notes, tasks, board, search, settings)

**Tabs:** Calendar · Notes · Tasks · Board (canvas) · Search · Translate · Settings (overlay)

**Key globals in script.js:**
- `appState` — all app data, saved via `saveState()` / loaded via `loadState()`
- `window.selectedIds[]` — multi-selection for board items
- `boardZoom`, `boardPanX/Y` — canvas transform state
- `activeTool` — current board tool ('pointer','draw','eraser','shape','text')

---

## UI/UX Design Guidelines

> When given tasks tagged with `skill.ui`, prioritize elegant, minimal, premium UI changes.

### Design Principles

**1. Google / Search style (Minimal & Direct)**
- Remove all non-essential elements — above the fold = core actions only
- Use generous whitespace to separate content groups
- Instant feedback: filters, search, inputs must respond in real-time

**2. Figma style (Power behind simplicity)**
- Contextual UI: tools/menus appear only when needed, hidden otherwise
- Micro-interactions: subtle hover effects, active states — refined, not flashy
- Consistent component system: no mismatched button sizes or input styles

**3. Asana style (Scientific organization)**
- Strong visual hierarchy: Primary text dark/large, secondary text gray/small
- Color-coded status: Pastel green (done), yellow/orange (in-progress), light red (error)
- Card/table structure: grouped info in soft rounded cards with light shadows

**4. Notes app style (Clean & Focused)**
- Neutral color mode: White/Light gray (light) or Black/Dark gray (dark)
- Typography: Inter, Roboto — line-height 1.5–1.6 for comfortable reading
- Soft borders: minimize hard lines, prefer whitespace or very faint dividers

### Technical CSS Standards

- **Glassmorphism/Soft UI**: `box-shadow: 0 4px 12px rgba(0,0,0,0.05)`
- **Border-radius**: Buttons/inputs `6-8px` · Cards/modals `12-24px`
- **Transitions**: Always `transition: all 0.2s ease-in-out` on hover/focus/active
- **Colors**: No raw `red/blue/green` — use tuned hex/HSL values

### UI Refactoring Process

Each time asked to fix UI, evaluate:
1. **Declutter** — any element with no real value? → hide or remove
2. **Group** — related items? → put in shared area
3. **Soften** — border/shadow too harsh? → reduce opacity
4. **Align** — all elements on grid/flex? → sync alignment

---

> **Note for AI**: When a task includes `skill.ui`, PRIORITIZE HTML/CSS changes toward elegant, non-garish design. Impress the user with subtlety and simplicity — not loud colors or overloaded UI.
