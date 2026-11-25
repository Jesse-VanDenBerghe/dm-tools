# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

# DM Tools

A DM toolbox for running tabletop RPG campaigns (D&D, Daggerheart, system-agnostic). Single-user, in-person group. The DM is the only user.

This is NOT an Obsidian overlay or markdown editor. It is a purpose-built DM tool that uses an Obsidian vault as its persistent data layer. Obsidian stores the world knowledge; this tool provides the workflows around it.

## Stack

- Nuxt 3 monolith (Vue 3 frontend, Nitro server routes)
- Obsidian vault for persistent world data (markdown + YAML frontmatter, read/write via fs)
- SQLite for live-session state (initiative, HP, conditions, timeline events)
- Two-tier DB: `app.db` for global settings + campaign registry, `data/{slug}.db` per campaign
- `better-sqlite3`, `gray-matter` for frontmatter parsing

## Session Lifecycle

Everything revolves around the three-phase session cycle. Every feature should serve one of these phases.

### Prep

Plan what might happen. The DM reviews the previous recap, checks open plot threads, and prepares situations (not a linear script -- sandbox-friendly encounter/scene cards the DM can deploy, skip, or improvise around). AI generation helps create NPCs, encounters, loot, locations, and descriptions to reduce prep effort.

Key elements: last session recap, open threads, prepared situations with linked entities, AI content generation.

### Run

Play the session. The prepared situations become a toolkit the DM can activate, skip, or improvise around. The focus is on minimizing note-taking friction during play through quick-capture buttons (NPC introduced, plot revealed, item given, location visited) that build a running timeline with auto-timestamps. Combat tracking handles initiative order, HP, and conditions. A slide-over panel provides quick-reference access to vault entities without leaving the session view.

Key elements: situation toolkit, quick-capture timeline, combat tracker, entity quick-reference.

### Recap

After the session. Review the captured timeline, write or AI-generate a session summary, update world state (mark NPCs as met, locations as visited, items as found), resolve completed plot threads, flag new threads for next prep, and save the session record to the vault. This feeds directly into the next session's prep phase.

Key elements: session summary, world state updates, thread management, save to vault.

## World Entities

Stored as markdown files with YAML frontmatter in the Obsidian vault. Five types: NPC, Location, Faction, Item, Lore. Each lives in `world/{type_dir}/` under the campaign's vault sub-path. Wikilinks (`[[slug]]`) connect entities and are rendered as clickable references in the UI.

## Multi-Campaign

Each campaign maps to a sub-folder in the vault and gets its own SQLite database for session data. Campaigns are switched via the sidebar. Server middleware resolves the active campaign per request and scopes the database and vault path accordingly.

## Architecture Notes

- Server middleware (`server/middleware/campaign.ts`) attaches `event.context.db`, `event.context.vault`, and `event.context.campaign` to every API request
- Vault API routes (`/api/vault/`) are exempt from campaign scoping only for settings/campaigns endpoints
- Entity CRUD is vault-only (no database tables for world entities)
- Session/combat state is database-only (ephemeral, per-campaign)
- DB paths are configurable via `APP_DB_PATH` and `DATA_DIR` env vars for test isolation

## Daggerheart Rules Reference

The local rules library is at `~/Documents/Daggerheart_Library/`. Before implementing or changing Daggerheart mechanics, read its `CLAUDE.md` and consult `RULES-INDEX.md` for the relevant printed book pages.

Follow the library's lookup protocol: read the indexed pages from `AI Library/Clean/Daggerheart-Prose.txt`, and use `Daggerheart-Tables.txt` for pages flagged as tables. Prefer the cited rulebook text over summaries or assumptions; do not blind-search whole-book files or use archived extractions.

## Commands

```bash
npm run dev          # dev server on :3000
npm run build        # production build
npm run test         # vitest watch
npm run test:run     # vitest single run
```

Run a single test file:
```bash
npx vitest run test/unit/server/vault.spec.ts
```

## Coding Patterns

### Server routes

Every route receives `event.context.db` (campaign DB), `event.context.vault` (VaultService), and `event.context.campaign`. Exempt routes (settings, campaigns list) must be listed in the middleware.

```ts
export default defineEventHandler(async (event) => {
  const { db, vault, campaign } = event.context
  // vault.readEntity('npc', slug), vault.listEntities('location'), etc.
})
```

### Vault entities

Entity files live at `{vaultSubPath}/world/{type_dir}/{name}.md` with YAML frontmatter. The `slug` frontmatter field (not the filename) is the lookup key. VaultService handles file rename when `name` changes. Entity types: `npc`, `location`, `faction`, `item`, `lore`, `scene`; sessions live in `sessions/`.

Wikilinks (`[[slug]]` or `[[slug|label]]`) in markdown body are parsed by the `useWikilinks` composable and resolved via `GET /api/vault/resolve/[slug]`.

### Database

Per-campaign DB (`data/{slug}.db`) holds all session-phase state. Global `app.db` holds campaigns registry and AI conversations/proposals. Schema is defined and migrated in `server/utils/db.ts` and `server/utils/appDb.ts`. Use `better-sqlite3` synchronous API throughout -- no async DB calls.

### Shared types

World entity interfaces and constants live in `types/entities.ts`. Import from there rather than redefining locally. `SCENE_TYPE_COLORS` and `ENTITY_TYPE_ICONS` are defined there.

### Composables

Composables in `composables/` are auto-imported. They own reactive state and call `useApi` (thin `$fetch` wrapper) for server communication. Keep server state out of composables -- they should only mirror what the server returns.
