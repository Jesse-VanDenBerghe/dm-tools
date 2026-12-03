# DM Tools

A purpose-built Dungeon Master toolbox for prepping, running, and recapping in-person tabletop RPG campaigns (with first-class **Daggerheart** support and system-agnostic workflows).

World knowledge stays in your **Obsidian vault** as plain Markdown files with YAML frontmatter, while live session state (scenes, timeline events, combat, battlemap tokens, table reveals, and AI chat) lives in **SQLite**.

![DM Tools — live session run view](docs/screenshot-run.png)

---

## Features

### Three-Phase Session Lifecycle
- **Prep** (`/sessions/[id]/prep`): Review the previous session recap, manage open plot threads, organize a flexible session flow builder with scenes, beats, outcomes, and prepared encounters.
- **Run** (`/sessions/[id]/run`): Activate or improvise scenes on the fly, log timestamped timeline events with one click, track combat on an interactive battlemap (draggable tokens, attacks, actions, conditions, Fear tracker, PC/adversary stat blocks, rest flows), and inspect any entity in a slide-over drawer without leaving the screen.
- **Recap** (`/sessions/[id]/recap`): Walk through captured timeline events and scenes, update world-entity statuses and plot threads, and draft or AI-generate a session summary saved back to the vault.

### Obsidian Vault World Management
- Direct Markdown + YAML frontmatter CRUD across entity types (`npc`, `pc`, `location`, `faction`, `item`, `lore`, `scene`, `session`, `adversary`, `environment`, `gmnote`) with configurable per-campaign folder mappings.
- Clickable `[[wikilinks]]`, full-text search, command palette (`Cmd/Ctrl+K`), and entity artwork with cropped circular token avatars.

### Live Player Table Display
- Open `/table/[id]` on a second screen or TV to push live scene atmosphere art, entity portraits, and battlemap views to players via Server-Sent Events (SSE), including drag-and-drop image uploads and custom cropping.

### Quill AI Assistant & MCP Server
- Built-in chat drawer (**Quill**) backed by a custom Model Context Protocol server ([`mcp/server.ts`](mcp/server.ts)) that gives the assistant structured read/search tools and **reviewable proposals** for vault edits (`propose_entity_update`, `propose_stat_block`, `propose_pc`).
- Supports `@`-mentions for vault entities, file/image/PDF attachments, and one-shot AI helpers during session recap (summary generation, title/thread suggestions).
- Switchable CLI provider on `/settings`:
  - **Claude CLI** (`claude -p`)
  - **Antigravity CLI** (`agy --print=...`)

### Multi-Campaign Support
- Each campaign maps to a subfolder inside your Obsidian vault and gets its own isolated SQLite database (`data/{slug}.db`), while global settings and the campaign registry live in `app.db`.

---

## Tech Stack

- **Framework:** [Nuxt 4](https://nuxt.com/) + [Vue 3](https://vuejs.org/) + TypeScript + Nitro server routes
- **Persistence:** `better-sqlite3` (synchronous SQLite), `gray-matter` + `yaml` (Obsidian vault Markdown/frontmatter), `marked`
- **AI / MCP:** `@modelcontextprotocol/sdk` + local `claude` or `agy` CLI
- **Icons & Testing:** `@lucide/vue`, [Vitest](https://vitest.dev/) (`@vue/test-utils`, `happy-dom`)

---

## Getting Started

### Prerequisites
- **Node.js** (v20+ recommended) & **npm**
- An **Obsidian vault** directory on disk
- *(Optional, for Quill AI)* **Claude Code CLI** (`claude`) and/or **Antigravity CLI** (`agy`), signed in locally

### Installation & Development

```bash
npm install
npm run dev
```

Open [http://localhost:3000/settings](http://localhost:3000/settings) to:
1. Set the absolute path to your **Obsidian vault**.
2. Create and activate your first **Campaign** (a subfolder inside the vault).
3. *(Optional)* Choose your **Quill AI** CLI provider (`Claude CLI` or `Antigravity (agy)`) and an optional model override.

---

## Environment Variables

| Variable | Default | Description |
| :--- | :--- | :--- |
| `APP_DB_PATH` | `./app.db` | Path to the global SQLite database (settings and campaign registry). |
| `DATA_DIR` | `./data` | Directory for per-campaign SQLite DBs, uploads, and Quill workspace configs. |
| `NUXT_BASE_URL` | `http://localhost:3000` | Base URL used by the MCP server (`mcp/server.ts`) when calling Nuxt APIs. |
| `DAGGERHEART_LIBRARY` | `~/Documents/Daggerheart_Library` | Optional local rules reference folder mounted read-only for Quill. |
| `QUILL_PROVIDER` | `claude` | Fallback AI provider (`claude` or `agy`) when not set in `/settings`. |
| `QUILL_MODEL` | `sonnet` | Default model passed to `claude` when no model override is set in `/settings`. |
| `QUILL_AGY_MODEL` | *(CLI default)* | Default model passed to `agy` when no model override is set in `/settings`. |
| `QUILL_TIMEOUT_MS` | `600000` | Maximum runtime (ms) for a single Quill CLI invocation. |

---

## Architecture & Project Structure

- **Two-tier storage:**
  - **Obsidian Vault** (`{vault_path}/{campaign.vaultSubPath}/`) is the source of truth for world entities and finished session records.
  - **Global `app.db`** stores global settings (`vault_path`, `active_campaign_id`, `ai_provider`, `ai_model`) and the campaign registry.
  - **Campaign `data/{slug}.db`** stores ephemeral/live session state, timelines, plot threads, combat/tokens, table reveals, AI conversations, proposals, and `agy` message history.
- **Request scoping:** Server middleware ([`server/middleware/campaign.ts`](server/middleware/campaign.ts)) resolves the active campaign on each API request and attaches `event.context.db`, `event.context.vault`, and `event.context.campaign`.

```text
dm-tools/
├── pages/          # Nuxt pages (index, settings, campaigns, sessions, world, table)
├── components/     # Vue UI components (session flow, combat/battlemap, recap, Quill chat)
├── composables/    # Auto-imported reactive client state & API wrappers
├── utils/          # Shared pure helpers (markdown, Daggerheart math, combat, facts)
├── types/          # Shared TypeScript interfaces for entities, combat, and Daggerheart
├── server/
│   ├── api/        # Nitro API routes (vault, sessions, combat, threads, table, ai, settings)
│   ├── middleware/ # Active-campaign DB & vault resolution
│   ├── prompts/    # Markdown prompt templates for Quill & recap generation
│   └── utils/      # SQLite schemas, VaultService, CLI runners, AI session management
├── mcp/            # Model Context Protocol server exposing dm-tools to AI CLIs
└── test/           # Vitest unit tests for server utilities, composables, MCP, and UI
```

---

## Commands

```bash
npm run dev       # Start Nuxt dev server on :3000
npm run build     # Production build
npm run preview   # Preview production build
npm run test      # Run Vitest in watch mode
npm run test:run  # Run Vitest test suite once
```
