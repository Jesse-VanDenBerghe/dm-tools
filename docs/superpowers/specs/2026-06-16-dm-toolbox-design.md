# DM Toolbox -- Foundation Design Spec

## Overview

A DM toolbox for running tabletop RPG campaigns (D&D, Daggerheart, system-agnostic). Minimizes prep effort through AI generation and structured workflows. Everything revolves around the **session lifecycle**: preparing situations, running the session, and recapping what happened.

This is NOT an Obsidian overlay. It is a purpose-built DM tool that uses an Obsidian vault as its data layer in the background. Notes are accessible via quick-reference but are a supporting feature, not core.

**Single user, in-person play, DM-only dashboard.**

## Stack

- **Nuxt 3 monolith** -- Vue 3 frontend, Nitro server routes as backend
- **Obsidian vault** -- markdown files with YAML frontmatter, read/write via `fs` + `gray-matter`
- **SQLite** -- ephemeral live-session state (initiative, HP, conditions)
- **Claude API** -- AI generation (placeholder, see Future Work)
- **Single command**: `npm run dev`

## Vault Structure

```
campaign-vault/
  _config/campaign.yml
  world/
    npcs/
    locations/
    factions/
    items/
    lore/
  sessions/
    session-001.md
    session-002.md
  templates/
    npc.md
    location.md
    faction.md
    item.md
    lore.md
    session.md
```

## Data Model (frontmatter schemas)

All entities use YAML frontmatter. Unknown fields pass through untouched. Wiki-links (`[[entity-name]]`) for relationships. Tags on everything. No system-specific fields in core.

### NPC
```yaml
type: npc
name: string
tags: string[]
status: alive | dead | missing | unknown
location: wiki-link
race: string
role: string
disposition: friendly | neutral | hostile | unknown
```

### Location
```yaml
type: location
name: string
tags: string[]
parent: wiki-link
location_type: string
```

### Faction
```yaml
type: faction
name: string
tags: string[]
status: active | disbanded | secret
allies: wiki-link[]
enemies: wiki-link[]
```

### Item
```yaml
type: item
name: string
tags: string[]
item_type: string
rarity: string
owner: wiki-link
```

### Lore
```yaml
type: lore
name: string
tags: string[]
category: string
```

### Session
```yaml
type: session
name: string
session_number: number
date: string
npcs_encountered: wiki-link[]
locations_visited: wiki-link[]
items_found: wiki-link[]
summary: string
```

## Session Lifecycle

The core loop: **Prep -> Run -> Recap**. Each phase is a distinct view. A session moves through these phases but the DM controls when transitions happen.

### Prep Phase

Goal: get ready for a session with minimal effort.

The DM reviews what happened last time, sees open plot threads, and prepares **situations** -- loose, sandbox-friendly content bundles (not linear scenes). Each situation links to relevant entities and describes what *could* happen, not what *will* happen. No implied order. AI generation helps create content (Future Work -- placeholder UI in foundation).

### Run Phase

Goal: use your prep as a guide while capturing what happens. Minimal friction.

The main area shows your prepared situations as a toolkit -- activate whichever one is relevant, skip others, improvise new ones on the fly. Entity cards give quick access to linked NPCs, locations, items, encounters. The right panel handles event capture (timestamped quick-capture buttons) and basic combat tracking (initiative, HP, conditions). Capture is a side activity, not the main event. Players drive the story; you pull from your prep.

### Recap Phase

Goal: turn sparse captured events into a proper session record.

The DM reviews/writes a session summary, updates entity states that changed during play, resolves or creates plot threads, and saves everything to the vault. The saved recap feeds into the next session's Prep view, closing the loop. AI summary generation is Future Work -- foundation supports manual writing.

## UI

- **Layout**: collapsible sidebar + Cmd+K command palette
- **Theme**: Clean Slate -- neutral dark gray (#141414 background), teal accent (#2ab5a0), no fantasy theming
- **Quick-reference slide-over**: accessible from anywhere via Cmd+K or entity clicks. Search vault, read entity details, dismiss. Supporting feature.
- **Auto-save**: debounced writes, file watcher for external Obsidian edits
- **Single user**: no auth, no player-facing views

## Foundation Scope (this implementation)

What gets built now:

1. **Project scaffolding** -- Nuxt 3 app, SQLite setup, dev tooling
2. **Vault service** -- CRUD for all entity types, frontmatter parsing, wiki-link resolution, file watching for external edits, template system
3. **Campaign config** -- campaign.yml for campaign-level settings
4. **Session lifecycle** -- session state management (prep/run/recap transitions), session creation, session list
5. **All three phases** -- functional but minimal. Enough to run a real session through the full loop. AI features are placeholder UI only.
6. **Basic combat tracker** -- initiative, HP, conditions in SQLite. Enhanced combat is Future Work.
7. **UI shell** -- sidebar, Cmd+K palette, Clean Slate theme, slide-over quick-reference panel
8. **Entity views** -- list and detail views for world entities (read from vault, basic editing)

## Future Work (not in this implementation)

These are explicitly deferred. They will be designed and built in separate sessions.

### AI Integration
- NPC generation (name, personality, appearance, secrets, voice)
- Encounter generation (monsters, tactics, terrain, difficulty)
- Loot/item generation (tables, themed rewards)
- Location description generation
- Situation flesh-out (expand a brief idea into full detail)
- Session summary generation from timeline events
- Improv assist during live play (names, descriptions, dialogue on the fly)
- Custom prompt / freeform AI requests

### Enhanced Combat Tracker
- Stat block quick-reference
- Ability/spell tracking
- Concentration tracking
- Death saves
- Lair actions / legendary actions
- Combat log export

### Enhanced Prep Toolkit
- Encounter builder with difficulty estimation
- Random table support
- Music/ambiance integration hooks
- Session scheduling

### Enhanced Recap
- XP / milestone tracking
- Automatic entity relationship graph updates
- Session-over-session analytics (most-seen NPCs, visited locations, etc.)

### Other
- Multi-campaign support
- Backup/export tools
- Mobile-friendly responsive layout for quick lookups during play
