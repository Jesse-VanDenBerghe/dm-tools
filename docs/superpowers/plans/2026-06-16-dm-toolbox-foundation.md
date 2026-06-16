# DM Toolbox Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the foundation for a DM toolbox -- project scaffolding, vault service, session lifecycle, UI shell, and minimal implementations of all three phases (prep, run, recap) so a DM can run a real session through the full loop.

**Architecture:** Nuxt 3 monolith with Nitro server routes as the API layer. The vault service reads/writes markdown files with YAML frontmatter from an Obsidian vault on disk. SQLite stores ephemeral live-session state (combat tracker). The frontend uses Vue 3 with auto-imported composables and a Clean Slate dark theme.

**Tech Stack:** Nuxt 3, Vue 3, Nitro, TypeScript, better-sqlite3, gray-matter, Vitest, @nuxt/test-utils

---

## File Structure

```
dm-tools/
  nuxt.config.ts
  package.json
  tsconfig.json
  vitest.config.ts
  app.vue
  assets/
    css/
      main.css                    # Clean Slate theme variables + base styles
  components/
    AppSidebar.vue                # collapsible sidebar navigation
    CommandPalette.vue            # Cmd+K palette
    SlideOver.vue                 # quick-reference slide-over panel
    EntityCard.vue                # inline entity preview card (reused everywhere)
    TimelineEntry.vue             # single timeline event in capture panel
  composables/
    useApi.ts                     # thin wrapper around $fetch for server API calls
    useCommandPalette.ts          # Cmd+K state management
    useSlideOver.ts               # slide-over open/close/content state
  layouts/
    default.vue                   # sidebar + main content + slide-over
  pages/
    index.vue                     # campaign dashboard / landing
    sessions/
      index.vue                   # session list
      [id]/
        prep.vue                  # prep phase view
        run.vue                   # run phase view
        recap.vue                 # recap phase view
    world/
      [type]/
        index.vue                 # entity list (npcs, locations, etc.)
        [slug].vue                # entity detail view
  server/
    api/
      vault/
        entities.get.ts           # list entities (optional ?type= filter)
        entities.post.ts          # create entity
        [type]/
          [slug].get.ts           # get single entity
          [slug].put.ts           # update entity
          [slug].delete.ts        # delete entity
      vault/
        search.get.ts             # search vault by name/tags/content
        templates/
          [type].get.ts           # get template for entity type
      sessions/
        index.get.ts              # list sessions
        index.post.ts             # create new session
        [id].get.ts               # get session with all data
        [id].put.ts               # update session
        [id]/
          situations.get.ts       # list situations for session
          situations.post.ts      # create situation
          situations/
            [situationId].put.ts  # update situation
            [situationId].delete.ts
          timeline.get.ts         # get timeline events
          timeline.post.ts        # add timeline event
          threads.get.ts          # get open threads
          threads.post.ts         # create thread
          threads/
            [threadId].put.ts     # update thread
      combat/
        index.get.ts              # get current combat state
        index.post.ts             # start combat (create encounter)
        index.delete.ts           # end combat
        combatants.post.ts        # add combatant
        combatants/
          [id].put.ts             # update combatant (HP, conditions)
          [id].delete.ts          # remove combatant
        turn.post.ts              # advance turn
    utils/
      vault.ts                    # vault service: read/write/list/search markdown files
      frontmatter.ts              # frontmatter parsing/serialization with gray-matter
      wikilinks.ts                # wiki-link parsing and resolution
      db.ts                       # SQLite connection + schema init
      campaign.ts                 # campaign.yml config reader
  test/
    unit/
      server/
        vault.spec.ts             # vault service tests
        frontmatter.spec.ts       # frontmatter parsing tests
        wikilinks.spec.ts         # wiki-link tests
        db.spec.ts                # SQLite schema + combat state tests
        campaign.spec.ts          # campaign config tests
  campaign-vault/                 # default vault location (gitignored, created on first run)
    _config/
      campaign.yml
    templates/
      npc.md
      location.md
      faction.md
      item.md
      lore.md
      session.md
    world/
      npcs/
      locations/
      factions/
      items/
      lore/
    sessions/
```

---

## Task 1: Project Scaffolding

**Files:**
- Create: `package.json`
- Create: `nuxt.config.ts`
- Create: `tsconfig.json`
- Create: `vitest.config.ts`
- Create: `app.vue`
- Create: `.gitignore`
- Create: `assets/css/main.css`

- [ ] **Step 1: Initialize Nuxt 3 project**

```bash
cd /Users/jevandenberghe/Documents/repos/personal/dm-tools
npx nuxi@latest init . --force --packageManager npm
```

This creates the base Nuxt 3 files. The `--force` flag allows initializing in the non-empty directory.

- [ ] **Step 2: Install dependencies**

```bash
npm install gray-matter better-sqlite3 yaml
npm install -D @types/better-sqlite3 @nuxt/test-utils vitest @vue/test-utils happy-dom
```

- [ ] **Step 3: Configure nuxt.config.ts**

Replace the generated `nuxt.config.ts` with:

```typescript
// nuxt.config.ts
export default defineNuxtConfig({
  compatibilityDate: '2025-06-16',
  devtools: { enabled: true },

  css: ['~/assets/css/main.css'],

  imports: {
    dirs: ['composables/**'],
  },

  nitro: {
    esbuild: {
      options: {
        target: 'esnext',
      },
    },
  },
})
```

- [ ] **Step 4: Create the Clean Slate theme**

```css
/* assets/css/main.css */
:root {
  --bg-primary: #141414;
  --bg-secondary: #1a1a1a;
  --bg-tertiary: #222222;
  --border: #2a2a2a;
  --text-primary: #e0e0e0;
  --text-secondary: #999999;
  --text-muted: #555555;
  --accent: #2ab5a0;
  --accent-bg: #1a2a28;
  --accent-border: #2a3a38;
  --red: #e05555;
  --red-bg: #2a1818;
  --orange: #e0a030;
  --orange-bg: #2a2518;
  --blue: #6a9fd8;
  --blue-bg: #1a1a2a;
  --purple: #a07cd4;
  --purple-bg: #1f1a2a;
}

*,
*::before,
*::after {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

html, body {
  background: var(--bg-primary);
  color: var(--text-primary);
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  font-size: 14px;
  line-height: 1.5;
  height: 100%;
  overflow: hidden;
}

a {
  color: var(--accent);
  text-decoration: none;
}

a:hover {
  text-decoration: underline;
}

input, textarea, select, button {
  font: inherit;
  color: inherit;
}

input, textarea, select {
  background: var(--bg-tertiary);
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 8px 12px;
}

input:focus, textarea:focus, select:focus {
  outline: none;
  border-color: var(--accent);
}

button {
  cursor: pointer;
  background: var(--bg-tertiary);
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 6px 14px;
}

button:hover {
  border-color: var(--accent);
}

::-webkit-scrollbar {
  width: 6px;
}

::-webkit-scrollbar-track {
  background: transparent;
}

::-webkit-scrollbar-thumb {
  background: var(--border);
  border-radius: 3px;
}
```

- [ ] **Step 5: Create vitest.config.ts**

```typescript
// vitest.config.ts
import { defineConfig } from 'vitest/config'
import { resolve } from 'path'

export default defineConfig({
  test: {
    include: ['test/**/*.spec.ts'],
    environment: 'node',
  },
  resolve: {
    alias: {
      '~': resolve(__dirname),
    },
  },
})
```

- [ ] **Step 6: Update .gitignore**

Add to the generated `.gitignore`:

```
# Vault data
campaign-vault/

# SQLite
*.db
*.db-journal

# Nuxt
.nuxt/
.output/
node_modules/
```

- [ ] **Step 7: Create a minimal app.vue**

```vue
<!-- app.vue -->
<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>
```

- [ ] **Step 8: Add test script to package.json**

Add to `scripts` in `package.json`:

```json
{
  "test": "vitest",
  "test:run": "vitest run"
}
```

- [ ] **Step 9: Verify everything works**

```bash
npm run dev
```

Expected: Nuxt dev server starts on http://localhost:3000 with a blank page (no pages yet).

```bash
npm run test:run
```

Expected: Vitest runs with 0 test files. No errors.

- [ ] **Step 10: Commit**

```bash
git add -A
git commit -m "feat: scaffold Nuxt 3 project with Clean Slate theme"
```

---

## Task 2: Vault Service -- Frontmatter Parsing

**Files:**
- Create: `server/utils/frontmatter.ts`
- Create: `test/unit/server/frontmatter.spec.ts`

- [ ] **Step 1: Write failing tests for frontmatter parsing**

```typescript
// test/unit/server/frontmatter.spec.ts
import { describe, it, expect } from 'vitest'
import { parseFrontmatter, serializeFrontmatter } from '~/server/utils/frontmatter'

describe('parseFrontmatter', () => {
  it('parses frontmatter and body from markdown', () => {
    const content = `---
type: npc
name: Goblin King
tags:
  - villain
  - boss
status: alive
---

# Goblin King

The self-proclaimed ruler.`

    const result = parseFrontmatter(content)
    expect(result.data.type).toBe('npc')
    expect(result.data.name).toBe('Goblin King')
    expect(result.data.tags).toEqual(['villain', 'boss'])
    expect(result.data.status).toBe('alive')
    expect(result.body).toContain('# Goblin King')
    expect(result.body).toContain('The self-proclaimed ruler.')
  })

  it('returns empty data for files without frontmatter', () => {
    const content = '# Just a heading\n\nSome text.'
    const result = parseFrontmatter(content)
    expect(result.data).toEqual({})
    expect(result.body).toContain('# Just a heading')
  })

  it('preserves unknown fields', () => {
    const content = `---
type: npc
name: Test
custom_field: custom_value
nested:
  key: value
---

Body.`

    const result = parseFrontmatter(content)
    expect(result.data.custom_field).toBe('custom_value')
    expect(result.data.nested).toEqual({ key: 'value' })
  })
})

describe('serializeFrontmatter', () => {
  it('combines data and body into markdown with frontmatter', () => {
    const data = { type: 'npc', name: 'Goblin King', tags: ['villain'] }
    const body = '# Goblin King\n\nDescription.'
    const result = serializeFrontmatter(data, body)
    expect(result).toContain('---')
    expect(result).toContain('type: npc')
    expect(result).toContain('name: Goblin King')
    expect(result).toContain('# Goblin King')
  })

  it('handles empty body', () => {
    const data = { type: 'location', name: 'Tavern' }
    const result = serializeFrontmatter(data, '')
    expect(result).toContain('type: location')
    expect(result).toContain('name: Tavern')
  })

  it('round-trips without data loss', () => {
    const original = `---
type: npc
name: Test
tags:
  - a
  - b
custom: value
---

Body text here.`

    const parsed = parseFrontmatter(original)
    const serialized = serializeFrontmatter(parsed.data, parsed.body)
    const reparsed = parseFrontmatter(serialized)

    expect(reparsed.data).toEqual(parsed.data)
    expect(reparsed.body.trim()).toBe(parsed.body.trim())
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

```bash
npm run test:run -- test/unit/server/frontmatter.spec.ts
```

Expected: FAIL -- module not found.

- [ ] **Step 3: Implement frontmatter utilities**

```typescript
// server/utils/frontmatter.ts
import matter from 'gray-matter'

export interface ParsedEntity {
  data: Record<string, unknown>
  body: string
}

export function parseFrontmatter(content: string): ParsedEntity {
  const { data, content: body } = matter(content)
  return { data, body: body.trimStart() }
}

export function serializeFrontmatter(data: Record<string, unknown>, body: string): string {
  return matter.stringify(body.startsWith('\n') ? body : `\n${body}`, data)
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
npm run test:run -- test/unit/server/frontmatter.spec.ts
```

Expected: All tests PASS.

- [ ] **Step 5: Commit**

```bash
git add server/utils/frontmatter.ts test/unit/server/frontmatter.spec.ts
git commit -m "feat: add frontmatter parsing with gray-matter"
```

---

## Task 3: Vault Service -- Wiki-link Parsing

**Files:**
- Create: `server/utils/wikilinks.ts`
- Create: `test/unit/server/wikilinks.spec.ts`

- [ ] **Step 1: Write failing tests**

```typescript
// test/unit/server/wikilinks.spec.ts
import { describe, it, expect } from 'vitest'
import { extractWikiLinks, resolveWikiLink, isWikiLink } from '~/server/utils/wikilinks'

describe('isWikiLink', () => {
  it('detects wiki-link strings', () => {
    expect(isWikiLink('[[Goblin King]]')).toBe(true)
    expect(isWikiLink('Goblin King')).toBe(false)
    expect(isWikiLink('[[]]')).toBe(false)
  })
})

describe('extractWikiLinks', () => {
  it('extracts wiki-links from markdown body', () => {
    const body = 'Met [[Goblin King]] at [[Thornfield Village]]. He mentioned [[Sword of Dawn]].'
    const links = extractWikiLinks(body)
    expect(links).toEqual(['Goblin King', 'Thornfield Village', 'Sword of Dawn'])
  })

  it('returns empty array when no links', () => {
    expect(extractWikiLinks('No links here.')).toEqual([])
  })

  it('extracts wiki-links from frontmatter values', () => {
    const data = {
      location: '[[Thornfield Village]]',
      allies: ['[[Iron Guild]]', '[[Merchants]]'],
      name: 'Plain string',
    }
    const links = extractWikiLinks(data)
    expect(links).toContain('Thornfield Village')
    expect(links).toContain('Iron Guild')
    expect(links).toContain('Merchants')
    expect(links).not.toContain('Plain string')
  })
})

describe('resolveWikiLink', () => {
  it('strips brackets from wiki-link', () => {
    expect(resolveWikiLink('[[Goblin King]]')).toBe('Goblin King')
  })

  it('returns plain strings as-is', () => {
    expect(resolveWikiLink('Goblin King')).toBe('Goblin King')
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

```bash
npm run test:run -- test/unit/server/wikilinks.spec.ts
```

Expected: FAIL.

- [ ] **Step 3: Implement wiki-link utilities**

```typescript
// server/utils/wikilinks.ts
const WIKILINK_RE = /\[\[([^\]]+)\]\]/g

export function isWikiLink(value: string): boolean {
  return /^\[\[[^\]]+\]\]$/.test(value)
}

export function resolveWikiLink(value: string): string {
  const match = value.match(/^\[\[([^\]]+)\]\]$/)
  return match ? match[1] : value
}

export function extractWikiLinks(source: string | Record<string, unknown>): string[] {
  const links: string[] = []

  if (typeof source === 'string') {
    let match: RegExpExecArray | null
    const re = new RegExp(WIKILINK_RE.source, 'g')
    while ((match = re.exec(source)) !== null) {
      links.push(match[1])
    }
    return links
  }

  for (const value of Object.values(source)) {
    if (typeof value === 'string' && isWikiLink(value)) {
      links.push(resolveWikiLink(value))
    } else if (Array.isArray(value)) {
      for (const item of value) {
        if (typeof item === 'string' && isWikiLink(item)) {
          links.push(resolveWikiLink(item))
        }
      }
    }
  }

  return links
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
npm run test:run -- test/unit/server/wikilinks.spec.ts
```

Expected: All tests PASS.

- [ ] **Step 5: Commit**

```bash
git add server/utils/wikilinks.ts test/unit/server/wikilinks.spec.ts
git commit -m "feat: add wiki-link parsing and extraction"
```

---

## Task 4: Vault Service -- File Operations

**Files:**
- Create: `server/utils/vault.ts`
- Create: `test/unit/server/vault.spec.ts`

- [ ] **Step 1: Write failing tests**

```typescript
// test/unit/server/vault.spec.ts
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdirSync, rmSync, existsSync } from 'fs'
import { join } from 'path'
import { VaultService } from '~/server/utils/vault'

const TEST_VAULT = join(__dirname, '__test-vault__')

function createVault() {
  mkdirSync(join(TEST_VAULT, 'world', 'npcs'), { recursive: true })
  mkdirSync(join(TEST_VAULT, 'world', 'locations'), { recursive: true })
  mkdirSync(join(TEST_VAULT, 'world', 'factions'), { recursive: true })
  mkdirSync(join(TEST_VAULT, 'world', 'items'), { recursive: true })
  mkdirSync(join(TEST_VAULT, 'world', 'lore'), { recursive: true })
  mkdirSync(join(TEST_VAULT, 'sessions'), { recursive: true })
  mkdirSync(join(TEST_VAULT, 'templates'), { recursive: true })
  mkdirSync(join(TEST_VAULT, '_config'), { recursive: true })
}

describe('VaultService', () => {
  let vault: VaultService

  beforeEach(() => {
    createVault()
    vault = new VaultService(TEST_VAULT)
  })

  afterEach(() => {
    rmSync(TEST_VAULT, { recursive: true, force: true })
  })

  it('creates and reads an entity', async () => {
    const data = { type: 'npc', name: 'Goblin King', tags: ['villain'], status: 'alive' }
    const body = '# Goblin King\n\nDescription here.'
    await vault.writeEntity('npc', 'goblin-king', data, body)

    const entity = await vault.readEntity('npc', 'goblin-king')
    expect(entity.data.name).toBe('Goblin King')
    expect(entity.data.type).toBe('npc')
    expect(entity.body).toContain('Description here.')
  })

  it('lists entities by type', async () => {
    await vault.writeEntity('npc', 'goblin-king', { type: 'npc', name: 'Goblin King' }, '')
    await vault.writeEntity('npc', 'maren', { type: 'npc', name: 'Maren' }, '')

    const npcs = await vault.listEntities('npc')
    expect(npcs).toHaveLength(2)
    expect(npcs.map(e => e.data.name).sort()).toEqual(['Goblin King', 'Maren'])
  })

  it('updates an existing entity', async () => {
    await vault.writeEntity('npc', 'goblin-king', { type: 'npc', name: 'Goblin King', status: 'alive' }, 'Body.')
    await vault.writeEntity('npc', 'goblin-king', { type: 'npc', name: 'Goblin King', status: 'dead' }, 'Updated body.')

    const entity = await vault.readEntity('npc', 'goblin-king')
    expect(entity.data.status).toBe('dead')
    expect(entity.body).toContain('Updated body.')
  })

  it('deletes an entity', async () => {
    await vault.writeEntity('npc', 'goblin-king', { type: 'npc', name: 'Goblin King' }, '')
    await vault.deleteEntity('npc', 'goblin-king')

    await expect(vault.readEntity('npc', 'goblin-king')).rejects.toThrow()
  })

  it('searches entities by name', async () => {
    await vault.writeEntity('npc', 'goblin-king', { type: 'npc', name: 'Goblin King' }, '')
    await vault.writeEntity('npc', 'maren', { type: 'npc', name: 'Maren' }, '')
    await vault.writeEntity('location', 'thornfield', { type: 'location', name: 'Thornfield Village' }, '')

    const results = await vault.search('goblin')
    expect(results).toHaveLength(1)
    expect(results[0].data.name).toBe('Goblin King')
  })

  it('searches across all types', async () => {
    await vault.writeEntity('npc', 'goblin-king', { type: 'npc', name: 'Goblin King', tags: ['boss'] }, '')
    await vault.writeEntity('location', 'goblin-cave', { type: 'location', name: 'Goblin Cave' }, '')

    const results = await vault.search('goblin')
    expect(results).toHaveLength(2)
  })

  it('resolves entity path for each type', () => {
    expect(vault.entityPath('npc', 'goblin-king')).toBe(join(TEST_VAULT, 'world', 'npcs', 'goblin-king.md'))
    expect(vault.entityPath('location', 'thornfield')).toBe(join(TEST_VAULT, 'world', 'locations', 'thornfield.md'))
    expect(vault.entityPath('session', 'session-001')).toBe(join(TEST_VAULT, 'sessions', 'session-001.md'))
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

```bash
npm run test:run -- test/unit/server/vault.spec.ts
```

Expected: FAIL.

- [ ] **Step 3: Implement VaultService**

```typescript
// server/utils/vault.ts
import { readFile, writeFile, readdir, unlink, mkdir } from 'fs/promises'
import { existsSync } from 'fs'
import { join } from 'path'
import { parseFrontmatter, serializeFrontmatter, type ParsedEntity } from './frontmatter'

const TYPE_DIRS: Record<string, string> = {
  npc: 'world/npcs',
  location: 'world/locations',
  faction: 'world/factions',
  item: 'world/items',
  lore: 'world/lore',
  session: 'sessions',
}

const ENTITY_TYPES = Object.keys(TYPE_DIRS)

export class VaultService {
  constructor(private vaultPath: string) {}

  entityPath(type: string, slug: string): string {
    const dir = TYPE_DIRS[type]
    if (!dir) throw new Error(`Unknown entity type: ${type}`)
    return join(this.vaultPath, dir, `${slug}.md`)
  }

  private dirPath(type: string): string {
    const dir = TYPE_DIRS[type]
    if (!dir) throw new Error(`Unknown entity type: ${type}`)
    return join(this.vaultPath, dir)
  }

  async readEntity(type: string, slug: string): Promise<ParsedEntity & { slug: string }> {
    const filePath = this.entityPath(type, slug)
    const content = await readFile(filePath, 'utf-8')
    const parsed = parseFrontmatter(content)
    return { ...parsed, slug }
  }

  async writeEntity(type: string, slug: string, data: Record<string, unknown>, body: string): Promise<void> {
    const filePath = this.entityPath(type, slug)
    const dir = join(filePath, '..')
    if (!existsSync(dir)) {
      await mkdir(dir, { recursive: true })
    }
    const content = serializeFrontmatter(data, body)
    await writeFile(filePath, content, 'utf-8')
  }

  async deleteEntity(type: string, slug: string): Promise<void> {
    const filePath = this.entityPath(type, slug)
    await unlink(filePath)
  }

  async listEntities(type: string): Promise<Array<ParsedEntity & { slug: string }>> {
    const dir = this.dirPath(type)
    if (!existsSync(dir)) return []

    const files = await readdir(dir)
    const mdFiles = files.filter(f => f.endsWith('.md'))

    const entities = await Promise.all(
      mdFiles.map(async (file) => {
        const slug = file.replace(/\.md$/, '')
        return this.readEntity(type, slug)
      })
    )

    return entities
  }

  async search(query: string): Promise<Array<ParsedEntity & { slug: string; entityType: string }>> {
    const q = query.toLowerCase()
    const results: Array<ParsedEntity & { slug: string; entityType: string }> = []

    for (const type of ENTITY_TYPES) {
      const entities = await this.listEntities(type)
      for (const entity of entities) {
        const name = String(entity.data.name ?? '').toLowerCase()
        const tags = (entity.data.tags as string[] ?? []).map(t => t.toLowerCase())
        if (name.includes(q) || tags.some(t => t.includes(q))) {
          results.push({ ...entity, entityType: type })
        }
      }
    }

    return results
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
npm run test:run -- test/unit/server/vault.spec.ts
```

Expected: All tests PASS.

- [ ] **Step 5: Commit**

```bash
git add server/utils/vault.ts test/unit/server/vault.spec.ts
git commit -m "feat: add vault service for entity CRUD and search"
```

---

## Task 5: Campaign Config + Vault Initialization

**Files:**
- Create: `server/utils/campaign.ts`
- Create: `test/unit/server/campaign.spec.ts`
- Create: `campaign-vault/_config/campaign.yml`
- Create: `campaign-vault/templates/npc.md`
- Create: `campaign-vault/templates/location.md`
- Create: `campaign-vault/templates/faction.md`
- Create: `campaign-vault/templates/item.md`
- Create: `campaign-vault/templates/lore.md`
- Create: `campaign-vault/templates/session.md`

- [ ] **Step 1: Write failing tests**

```typescript
// test/unit/server/campaign.spec.ts
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdirSync, writeFileSync, rmSync } from 'fs'
import { join } from 'path'
import { readCampaignConfig, type CampaignConfig } from '~/server/utils/campaign'

const TEST_VAULT = join(__dirname, '__test-campaign-vault__')

describe('readCampaignConfig', () => {
  beforeEach(() => {
    mkdirSync(join(TEST_VAULT, '_config'), { recursive: true })
  })

  afterEach(() => {
    rmSync(TEST_VAULT, { recursive: true, force: true })
  })

  it('reads campaign.yml', () => {
    writeFileSync(join(TEST_VAULT, '_config', 'campaign.yml'), `
name: "Test Campaign"
description: "A test campaign"
`)
    const config = readCampaignConfig(TEST_VAULT)
    expect(config.name).toBe('Test Campaign')
    expect(config.description).toBe('A test campaign')
  })

  it('returns defaults when file is missing', () => {
    const config = readCampaignConfig(join(TEST_VAULT, 'nonexistent'))
    expect(config.name).toBe('Untitled Campaign')
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

```bash
npm run test:run -- test/unit/server/campaign.spec.ts
```

Expected: FAIL.

- [ ] **Step 3: Implement campaign config**

```typescript
// server/utils/campaign.ts
import { readFileSync, existsSync } from 'fs'
import { join } from 'path'
import { parse } from 'yaml'

export interface CampaignConfig {
  name: string
  description: string
}

export function readCampaignConfig(vaultPath: string): CampaignConfig {
  const configPath = join(vaultPath, '_config', 'campaign.yml')

  if (!existsSync(configPath)) {
    return { name: 'Untitled Campaign', description: '' }
  }

  const content = readFileSync(configPath, 'utf-8')
  const parsed = parse(content) ?? {}

  return {
    name: parsed.name ?? 'Untitled Campaign',
    description: parsed.description ?? '',
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
npm run test:run -- test/unit/server/campaign.spec.ts
```

Expected: All tests PASS.

- [ ] **Step 5: Create default vault with templates**

Create `campaign-vault/_config/campaign.yml`:

```yaml
name: "My Campaign"
description: ""
```

Create `campaign-vault/templates/npc.md`:

```markdown
---
type: npc
name: ""
tags: []
status: unknown
location: ""
race: ""
role: ""
disposition: unknown
---

```

Create `campaign-vault/templates/location.md`:

```markdown
---
type: location
name: ""
tags: []
parent: ""
location_type: ""
---

```

Create `campaign-vault/templates/faction.md`:

```markdown
---
type: faction
name: ""
tags: []
status: active
allies: []
enemies: []
---

```

Create `campaign-vault/templates/item.md`:

```markdown
---
type: item
name: ""
tags: []
item_type: ""
rarity: ""
owner: ""
---

```

Create `campaign-vault/templates/lore.md`:

```markdown
---
type: lore
name: ""
tags: []
category: ""
---

```

Create `campaign-vault/templates/session.md`:

```markdown
---
type: session
name: ""
session_number: 0
date: ""
npcs_encountered: []
locations_visited: []
items_found: []
summary: ""
---

```

Also create the empty world directories:

```bash
mkdir -p campaign-vault/world/{npcs,locations,factions,items,lore}
mkdir -p campaign-vault/sessions
```

Add `.gitkeep` files to empty directories so git tracks them:

```bash
for dir in campaign-vault/world/{npcs,locations,factions,items,lore} campaign-vault/sessions; do
  touch "$dir/.gitkeep"
done
```

- [ ] **Step 6: Commit**

```bash
git add server/utils/campaign.ts test/unit/server/campaign.spec.ts
git commit -m "feat: add campaign config reader and default vault templates"
```

Note: `campaign-vault/` is gitignored. The templates and default config will be created by a vault initialization function (or manually copied). For development, having them locally is enough.

---

## Task 6: SQLite Setup + Combat Schema

**Files:**
- Create: `server/utils/db.ts`
- Create: `test/unit/server/db.spec.ts`

- [ ] **Step 1: Write failing tests**

```typescript
// test/unit/server/db.spec.ts
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { createDatabase, type Database } from '~/server/utils/db'
import { unlinkSync, existsSync } from 'fs'

const TEST_DB_PATH = ':memory:'

describe('Database', () => {
  let db: Database

  beforeEach(() => {
    db = createDatabase(TEST_DB_PATH)
  })

  afterEach(() => {
    db.close()
  })

  describe('sessions table', () => {
    it('creates a session', () => {
      const result = db.createSession({ vaultSessionSlug: 'session-001', phase: 'prep' })
      expect(result.id).toBeDefined()
      expect(result.phase).toBe('prep')
    })

    it('transitions session phase', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'prep' })
      db.updateSessionPhase(session.id, 'run')
      const updated = db.getSession(session.id)
      expect(updated!.phase).toBe('run')
    })
  })

  describe('combatants table', () => {
    it('adds combatants to a session', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'run' })
      db.addCombatant(session.id, { name: 'Goblin', initiative: 15, maxHp: 30, currentHp: 30, isPlayer: false })
      db.addCombatant(session.id, { name: 'Fighter', initiative: 18, maxHp: 52, currentHp: 52, isPlayer: true })

      const combatants = db.getCombatants(session.id)
      expect(combatants).toHaveLength(2)
      expect(combatants[0].name).toBe('Fighter') // sorted by initiative desc
      expect(combatants[1].name).toBe('Goblin')
    })

    it('updates combatant HP', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'run' })
      const combatant = db.addCombatant(session.id, { name: 'Goblin', initiative: 15, maxHp: 30, currentHp: 30, isPlayer: false })
      db.updateCombatant(combatant.id, { currentHp: 12 })

      const updated = db.getCombatants(session.id)
      expect(updated[0].currentHp).toBe(12)
    })

    it('updates combatant conditions', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'run' })
      const combatant = db.addCombatant(session.id, { name: 'Goblin', initiative: 15, maxHp: 30, currentHp: 30, isPlayer: false })
      db.updateCombatant(combatant.id, { conditions: 'prone,poisoned' })

      const updated = db.getCombatants(session.id)
      expect(updated[0].conditions).toBe('prone,poisoned')
    })

    it('removes a combatant', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'run' })
      const combatant = db.addCombatant(session.id, { name: 'Goblin', initiative: 15, maxHp: 30, currentHp: 30, isPlayer: false })
      db.removeCombatant(combatant.id)

      const combatants = db.getCombatants(session.id)
      expect(combatants).toHaveLength(0)
    })
  })

  describe('combat state', () => {
    it('tracks current round and turn', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'run' })
      db.startCombat(session.id)

      const state = db.getCombatState(session.id)
      expect(state!.round).toBe(1)
      expect(state!.turnIndex).toBe(0)
      expect(state!.active).toBe(true)
    })

    it('advances turn', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'run' })
      db.addCombatant(session.id, { name: 'A', initiative: 20, maxHp: 10, currentHp: 10, isPlayer: true })
      db.addCombatant(session.id, { name: 'B', initiative: 10, maxHp: 10, currentHp: 10, isPlayer: false })
      db.startCombat(session.id)

      db.advanceTurn(session.id)
      const state = db.getCombatState(session.id)
      expect(state!.turnIndex).toBe(1)

      db.advanceTurn(session.id)
      const state2 = db.getCombatState(session.id)
      expect(state2!.round).toBe(2)
      expect(state2!.turnIndex).toBe(0)
    })

    it('ends combat', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'run' })
      db.startCombat(session.id)
      db.endCombat(session.id)

      const state = db.getCombatState(session.id)
      expect(state!.active).toBe(false)
    })
  })

  describe('timeline events', () => {
    it('adds and retrieves timeline events', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'run' })
      db.addTimelineEvent(session.id, { eventType: 'npc_met', content: 'Met Maren', entityRef: 'maren' })
      db.addTimelineEvent(session.id, { eventType: 'note', content: 'Good RP moment' })

      const events = db.getTimelineEvents(session.id)
      expect(events).toHaveLength(2)
      expect(events[0].eventType).toBe('npc_met')
      expect(events[1].eventType).toBe('note')
    })
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

```bash
npm run test:run -- test/unit/server/db.spec.ts
```

Expected: FAIL.

- [ ] **Step 3: Implement database layer**

```typescript
// server/utils/db.ts
import BetterSqlite3 from 'better-sqlite3'

export interface Session {
  id: number
  vaultSessionSlug: string
  phase: 'prep' | 'run' | 'recap'
  createdAt: string
}

export interface Combatant {
  id: number
  sessionId: number
  name: string
  initiative: number
  maxHp: number
  currentHp: number
  conditions: string
  isPlayer: boolean
}

export interface CombatState {
  sessionId: number
  round: number
  turnIndex: number
  active: boolean
}

export interface TimelineEvent {
  id: number
  sessionId: number
  eventType: string
  content: string
  entityRef: string | null
  createdAt: string
}

export interface Database {
  close(): void

  createSession(input: { vaultSessionSlug: string; phase: string }): Session
  getSession(id: number): Session | undefined
  updateSessionPhase(id: number, phase: string): void
  listSessions(): Session[]

  addCombatant(sessionId: number, input: { name: string; initiative: number; maxHp: number; currentHp: number; isPlayer: boolean }): Combatant
  getCombatants(sessionId: number): Combatant[]
  updateCombatant(id: number, updates: Partial<Pick<Combatant, 'currentHp' | 'conditions' | 'initiative'>>): void
  removeCombatant(id: number): void

  startCombat(sessionId: number): void
  getCombatState(sessionId: number): CombatState | undefined
  advanceTurn(sessionId: number): void
  endCombat(sessionId: number): void

  addTimelineEvent(sessionId: number, input: { eventType: string; content: string; entityRef?: string }): TimelineEvent
  getTimelineEvents(sessionId: number): TimelineEvent[]
}

export function createDatabase(dbPath: string): Database {
  const sqlite = new BetterSqlite3(dbPath)
  sqlite.pragma('journal_mode = WAL')

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      vault_session_slug TEXT NOT NULL,
      phase TEXT NOT NULL DEFAULT 'prep',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS combatants (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL REFERENCES sessions(id),
      name TEXT NOT NULL,
      initiative INTEGER NOT NULL DEFAULT 0,
      max_hp INTEGER NOT NULL DEFAULT 0,
      current_hp INTEGER NOT NULL DEFAULT 0,
      conditions TEXT NOT NULL DEFAULT '',
      is_player INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS combat_state (
      session_id INTEGER PRIMARY KEY REFERENCES sessions(id),
      round INTEGER NOT NULL DEFAULT 1,
      turn_index INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS timeline_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL REFERENCES sessions(id),
      event_type TEXT NOT NULL,
      content TEXT NOT NULL DEFAULT '',
      entity_ref TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `)

  function mapSession(row: Record<string, unknown>): Session {
    return {
      id: row.id as number,
      vaultSessionSlug: row.vault_session_slug as string,
      phase: row.phase as Session['phase'],
      createdAt: row.created_at as string,
    }
  }

  function mapCombatant(row: Record<string, unknown>): Combatant {
    return {
      id: row.id as number,
      sessionId: row.session_id as number,
      name: row.name as string,
      initiative: row.initiative as number,
      maxHp: row.max_hp as number,
      currentHp: row.current_hp as number,
      conditions: row.conditions as string,
      isPlayer: Boolean(row.is_player),
    }
  }

  function mapTimelineEvent(row: Record<string, unknown>): TimelineEvent {
    return {
      id: row.id as number,
      sessionId: row.session_id as number,
      eventType: row.event_type as string,
      content: row.content as string,
      entityRef: (row.entity_ref as string) || null,
      createdAt: row.created_at as string,
    }
  }

  return {
    close() {
      sqlite.close()
    },

    createSession({ vaultSessionSlug, phase }) {
      const stmt = sqlite.prepare('INSERT INTO sessions (vault_session_slug, phase) VALUES (?, ?)')
      const result = stmt.run(vaultSessionSlug, phase)
      return mapSession(sqlite.prepare('SELECT * FROM sessions WHERE id = ?').get(result.lastInsertRowid) as Record<string, unknown>)
    },

    getSession(id) {
      const row = sqlite.prepare('SELECT * FROM sessions WHERE id = ?').get(id) as Record<string, unknown> | undefined
      return row ? mapSession(row) : undefined
    },

    updateSessionPhase(id, phase) {
      sqlite.prepare('UPDATE sessions SET phase = ? WHERE id = ?').run(phase, id)
    },

    listSessions() {
      const rows = sqlite.prepare('SELECT * FROM sessions ORDER BY created_at DESC').all() as Record<string, unknown>[]
      return rows.map(mapSession)
    },

    addCombatant(sessionId, { name, initiative, maxHp, currentHp, isPlayer }) {
      const stmt = sqlite.prepare('INSERT INTO combatants (session_id, name, initiative, max_hp, current_hp, is_player) VALUES (?, ?, ?, ?, ?, ?)')
      const result = stmt.run(sessionId, name, initiative, maxHp, currentHp, isPlayer ? 1 : 0)
      return mapCombatant(sqlite.prepare('SELECT * FROM combatants WHERE id = ?').get(result.lastInsertRowid) as Record<string, unknown>)
    },

    getCombatants(sessionId) {
      const rows = sqlite.prepare('SELECT * FROM combatants WHERE session_id = ? ORDER BY initiative DESC').all(sessionId) as Record<string, unknown>[]
      return rows.map(mapCombatant)
    },

    updateCombatant(id, updates) {
      const sets: string[] = []
      const values: unknown[] = []
      if (updates.currentHp !== undefined) { sets.push('current_hp = ?'); values.push(updates.currentHp) }
      if (updates.conditions !== undefined) { sets.push('conditions = ?'); values.push(updates.conditions) }
      if (updates.initiative !== undefined) { sets.push('initiative = ?'); values.push(updates.initiative) }
      if (sets.length === 0) return
      values.push(id)
      sqlite.prepare(`UPDATE combatants SET ${sets.join(', ')} WHERE id = ?`).run(...values)
    },

    removeCombatant(id) {
      sqlite.prepare('DELETE FROM combatants WHERE id = ?').run(id)
    },

    startCombat(sessionId) {
      sqlite.prepare('INSERT OR REPLACE INTO combat_state (session_id, round, turn_index, active) VALUES (?, 1, 0, 1)').run(sessionId)
    },

    getCombatState(sessionId) {
      const row = sqlite.prepare('SELECT * FROM combat_state WHERE session_id = ?').get(sessionId) as Record<string, unknown> | undefined
      if (!row) return undefined
      return {
        sessionId: row.session_id as number,
        round: row.round as number,
        turnIndex: row.turn_index as number,
        active: Boolean(row.active),
      }
    },

    advanceTurn(sessionId) {
      const state = this.getCombatState(sessionId)
      if (!state || !state.active) return
      const combatants = this.getCombatants(sessionId)
      if (combatants.length === 0) return

      let nextIndex = state.turnIndex + 1
      let nextRound = state.round
      if (nextIndex >= combatants.length) {
        nextIndex = 0
        nextRound++
      }
      sqlite.prepare('UPDATE combat_state SET turn_index = ?, round = ? WHERE session_id = ?').run(nextIndex, nextRound, sessionId)
    },

    endCombat(sessionId) {
      sqlite.prepare('UPDATE combat_state SET active = 0 WHERE session_id = ?').run(sessionId)
    },

    addTimelineEvent(sessionId, { eventType, content, entityRef }) {
      const stmt = sqlite.prepare('INSERT INTO timeline_events (session_id, event_type, content, entity_ref) VALUES (?, ?, ?, ?)')
      const result = stmt.run(sessionId, eventType, content, entityRef ?? null)
      return mapTimelineEvent(sqlite.prepare('SELECT * FROM timeline_events WHERE id = ?').get(result.lastInsertRowid) as Record<string, unknown>)
    },

    getTimelineEvents(sessionId) {
      const rows = sqlite.prepare('SELECT * FROM timeline_events WHERE session_id = ? ORDER BY created_at ASC, id ASC').all(sessionId) as Record<string, unknown>[]
      return rows.map(mapTimelineEvent)
    },
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
npm run test:run -- test/unit/server/db.spec.ts
```

Expected: All tests PASS.

- [ ] **Step 5: Commit**

```bash
git add server/utils/db.ts test/unit/server/db.spec.ts
git commit -m "feat: add SQLite database with session, combat, and timeline tables"
```

---

## Task 7: Server API -- Vault Endpoints

**Files:**
- Create: `server/utils/vaultInstance.ts`
- Create: `server/api/vault/entities.get.ts`
- Create: `server/api/vault/entities.post.ts`
- Create: `server/api/vault/[type]/[slug].get.ts`
- Create: `server/api/vault/[type]/[slug].put.ts`
- Create: `server/api/vault/[type]/[slug].delete.ts`
- Create: `server/api/vault/search.get.ts`

- [ ] **Step 1: Create shared vault instance**

```typescript
// server/utils/vaultInstance.ts
import { join } from 'path'
import { VaultService } from './vault'

const vaultPath = join(process.cwd(), 'campaign-vault')

export const vault = new VaultService(vaultPath)
```

- [ ] **Step 2: Implement list entities endpoint**

```typescript
// server/api/vault/entities.get.ts
import { vault } from '~/server/utils/vaultInstance'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const type = query.type as string | undefined

  if (type) {
    return vault.listEntities(type)
  }

  const types = ['npc', 'location', 'faction', 'item', 'lore']
  const all = await Promise.all(types.map(async (t) => {
    const entities = await vault.listEntities(t)
    return entities.map(e => ({ ...e, entityType: t }))
  }))

  return all.flat()
})
```

- [ ] **Step 3: Implement create entity endpoint**

```typescript
// server/api/vault/entities.post.ts
import { vault } from '~/server/utils/vaultInstance'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const { type, slug, data, content } = body

  if (!type || !slug || !data) {
    throw createError({ statusCode: 400, message: 'type, slug, and data are required' })
  }

  await vault.writeEntity(type, slug, data, content ?? '')
  return vault.readEntity(type, slug)
})
```

- [ ] **Step 4: Implement get/update/delete entity endpoints**

```typescript
// server/api/vault/[type]/[slug].get.ts
import { vault } from '~/server/utils/vaultInstance'

export default defineEventHandler(async (event) => {
  const type = getRouterParam(event, 'type')!
  const slug = getRouterParam(event, 'slug')!

  try {
    return await vault.readEntity(type, slug)
  } catch {
    throw createError({ statusCode: 404, message: `Entity not found: ${type}/${slug}` })
  }
})
```

```typescript
// server/api/vault/[type]/[slug].put.ts
import { vault } from '~/server/utils/vaultInstance'

export default defineEventHandler(async (event) => {
  const type = getRouterParam(event, 'type')!
  const slug = getRouterParam(event, 'slug')!
  const body = await readBody(event)
  const { data, content } = body

  if (!data) {
    throw createError({ statusCode: 400, message: 'data is required' })
  }

  await vault.writeEntity(type, slug, data, content ?? '')
  return vault.readEntity(type, slug)
})
```

```typescript
// server/api/vault/[type]/[slug].delete.ts
import { vault } from '~/server/utils/vaultInstance'

export default defineEventHandler(async (event) => {
  const type = getRouterParam(event, 'type')!
  const slug = getRouterParam(event, 'slug')!

  try {
    await vault.deleteEntity(type, slug)
    return { success: true }
  } catch {
    throw createError({ statusCode: 404, message: `Entity not found: ${type}/${slug}` })
  }
})
```

- [ ] **Step 5: Implement search endpoint**

```typescript
// server/api/vault/search.get.ts
import { vault } from '~/server/utils/vaultInstance'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const q = query.q as string

  if (!q) {
    throw createError({ statusCode: 400, message: 'q parameter is required' })
  }

  return vault.search(q)
})
```

- [ ] **Step 6: Verify endpoints work**

```bash
npm run dev
```

Then test with curl:

```bash
curl http://localhost:3000/api/vault/entities
curl "http://localhost:3000/api/vault/search?q=test"
```

Expected: Empty arrays (no entities yet). No errors.

- [ ] **Step 7: Commit**

```bash
git add server/api/ server/utils/vaultInstance.ts
git commit -m "feat: add vault REST API endpoints"
```

---

## Task 8: Server API -- Session + Combat + Timeline Endpoints

**Files:**
- Create: `server/utils/dbInstance.ts`
- Create: `server/api/sessions/index.get.ts`
- Create: `server/api/sessions/index.post.ts`
- Create: `server/api/sessions/[id].get.ts`
- Create: `server/api/sessions/[id].put.ts`
- Create: `server/api/sessions/[id]/timeline.get.ts`
- Create: `server/api/sessions/[id]/timeline.post.ts`
- Create: `server/api/sessions/[id]/situations.get.ts`
- Create: `server/api/sessions/[id]/situations.post.ts`
- Create: `server/api/sessions/[id]/threads.get.ts`
- Create: `server/api/sessions/[id]/threads.post.ts`
- Create: `server/api/combat/index.get.ts`
- Create: `server/api/combat/index.post.ts`
- Create: `server/api/combat/index.delete.ts`
- Create: `server/api/combat/combatants.post.ts`
- Create: `server/api/combat/combatants/[id].put.ts`
- Create: `server/api/combat/combatants/[id].delete.ts`
- Create: `server/api/combat/turn.post.ts`

- [ ] **Step 1: Create shared db instance**

```typescript
// server/utils/dbInstance.ts
import { join } from 'path'
import { createDatabase } from './db'

const dbPath = join(process.cwd(), 'dm-tools.db')

export const db = createDatabase(dbPath)
```

- [ ] **Step 2: Implement session endpoints**

```typescript
// server/api/sessions/index.get.ts
import { db } from '~/server/utils/dbInstance'

export default defineEventHandler(() => {
  return db.listSessions()
})
```

```typescript
// server/api/sessions/index.post.ts
import { db } from '~/server/utils/dbInstance'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const { vaultSessionSlug, phase } = body

  if (!vaultSessionSlug) {
    throw createError({ statusCode: 400, message: 'vaultSessionSlug is required' })
  }

  return db.createSession({ vaultSessionSlug, phase: phase ?? 'prep' })
})
```

```typescript
// server/api/sessions/[id].get.ts
import { db } from '~/server/utils/dbInstance'

export default defineEventHandler((event) => {
  const id = Number(getRouterParam(event, 'id'))
  const session = db.getSession(id)

  if (!session) {
    throw createError({ statusCode: 404, message: 'Session not found' })
  }

  const timeline = db.getTimelineEvents(id)
  const combatState = db.getCombatState(id)
  const combatants = db.getCombatants(id)

  return { ...session, timeline, combatState, combatants }
})
```

```typescript
// server/api/sessions/[id].put.ts
import { db } from '~/server/utils/dbInstance'

export default defineEventHandler(async (event) => {
  const id = Number(getRouterParam(event, 'id'))
  const body = await readBody(event)

  if (body.phase) {
    db.updateSessionPhase(id, body.phase)
  }

  return db.getSession(id)
})
```

- [ ] **Step 3: Implement timeline endpoints**

```typescript
// server/api/sessions/[id]/timeline.get.ts
import { db } from '~/server/utils/dbInstance'

export default defineEventHandler((event) => {
  const id = Number(getRouterParam(event, 'id'))
  return db.getTimelineEvents(id)
})
```

```typescript
// server/api/sessions/[id]/timeline.post.ts
import { db } from '~/server/utils/dbInstance'

export default defineEventHandler(async (event) => {
  const id = Number(getRouterParam(event, 'id'))
  const body = await readBody(event)
  const { eventType, content, entityRef } = body

  if (!eventType || !content) {
    throw createError({ statusCode: 400, message: 'eventType and content are required' })
  }

  return db.addTimelineEvent(id, { eventType, content, entityRef })
})
```

- [ ] **Step 4: Implement combat endpoints**

```typescript
// server/api/combat/index.get.ts
import { db } from '~/server/utils/dbInstance'

export default defineEventHandler((event) => {
  const query = getQuery(event)
  const sessionId = Number(query.sessionId)

  if (!sessionId) {
    throw createError({ statusCode: 400, message: 'sessionId is required' })
  }

  const state = db.getCombatState(sessionId)
  const combatants = db.getCombatants(sessionId)
  return { state, combatants }
})
```

```typescript
// server/api/combat/index.post.ts
import { db } from '~/server/utils/dbInstance'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const { sessionId } = body

  if (!sessionId) {
    throw createError({ statusCode: 400, message: 'sessionId is required' })
  }

  db.startCombat(sessionId)
  return db.getCombatState(sessionId)
})
```

```typescript
// server/api/combat/index.delete.ts
import { db } from '~/server/utils/dbInstance'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const { sessionId } = body

  if (!sessionId) {
    throw createError({ statusCode: 400, message: 'sessionId is required' })
  }

  db.endCombat(sessionId)
  return { success: true }
})
```

```typescript
// server/api/combat/combatants.post.ts
import { db } from '~/server/utils/dbInstance'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const { sessionId, name, initiative, maxHp, currentHp, isPlayer } = body

  if (!sessionId || !name) {
    throw createError({ statusCode: 400, message: 'sessionId and name are required' })
  }

  return db.addCombatant(sessionId, {
    name,
    initiative: initiative ?? 0,
    maxHp: maxHp ?? 0,
    currentHp: currentHp ?? maxHp ?? 0,
    isPlayer: isPlayer ?? false,
  })
})
```

```typescript
// server/api/combat/combatants/[id].put.ts
import { db } from '~/server/utils/dbInstance'

export default defineEventHandler(async (event) => {
  const id = Number(getRouterParam(event, 'id'))
  const body = await readBody(event)
  db.updateCombatant(id, body)
  return { success: true }
})
```

```typescript
// server/api/combat/combatants/[id].delete.ts
import { db } from '~/server/utils/dbInstance'

export default defineEventHandler((event) => {
  const id = Number(getRouterParam(event, 'id'))
  db.removeCombatant(id)
  return { success: true }
})
```

```typescript
// server/api/combat/turn.post.ts
import { db } from '~/server/utils/dbInstance'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const { sessionId } = body

  if (!sessionId) {
    throw createError({ statusCode: 400, message: 'sessionId is required' })
  }

  db.advanceTurn(sessionId)
  const state = db.getCombatState(sessionId)
  const combatants = db.getCombatants(sessionId)
  return { state, combatants }
})
```

- [ ] **Step 5: Add placeholder situation and thread endpoints**

Situations and threads are stored in the vault as part of session files. For now, use simple JSON in the SQLite database to keep the foundation simple. Add tables for them.

Add to `db.ts` schema (after the existing tables):

```sql
CREATE TABLE IF NOT EXISTS situations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id INTEGER NOT NULL REFERENCES sessions(id),
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  situation_type TEXT NOT NULL DEFAULT '',
  trigger_hint TEXT NOT NULL DEFAULT '',
  linked_entities TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'prepared',
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS threads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id INTEGER NOT NULL REFERENCES sessions(id),
  description TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'active',
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
```

Add corresponding methods to the `Database` interface and implementation in `db.ts`:

```typescript
// Add to Database interface:
addSituation(sessionId: number, input: { name: string; description?: string; situationType?: string; triggerHint?: string; linkedEntities?: string }): { id: number }
getSituations(sessionId: number): Array<{ id: number; sessionId: number; name: string; description: string; situationType: string; triggerHint: string; linkedEntities: string; status: string; sortOrder: number }>
updateSituation(id: number, updates: Record<string, unknown>): void
deleteSituation(id: number): void

addThread(sessionId: number, input: { description: string; priority?: string }): { id: number }
getThreads(sessionId: number): Array<{ id: number; sessionId: number; description: string; priority: string; status: string; createdAt: string }>
updateThread(id: number, updates: Record<string, unknown>): void
```

Implement them following the same pattern as combatants (prepare statements, map rows).

Then create the API route files:

```typescript
// server/api/sessions/[id]/situations.get.ts
import { db } from '~/server/utils/dbInstance'

export default defineEventHandler((event) => {
  const id = Number(getRouterParam(event, 'id'))
  return db.getSituations(id)
})
```

```typescript
// server/api/sessions/[id]/situations.post.ts
import { db } from '~/server/utils/dbInstance'

export default defineEventHandler(async (event) => {
  const id = Number(getRouterParam(event, 'id'))
  const body = await readBody(event)
  return db.addSituation(id, body)
})
```

```typescript
// server/api/sessions/[id]/threads.get.ts
import { db } from '~/server/utils/dbInstance'

export default defineEventHandler((event) => {
  const id = Number(getRouterParam(event, 'id'))
  return db.getThreads(id)
})
```

```typescript
// server/api/sessions/[id]/threads.post.ts
import { db } from '~/server/utils/dbInstance'

export default defineEventHandler(async (event) => {
  const id = Number(getRouterParam(event, 'id'))
  const body = await readBody(event)
  return db.addThread(id, body)
})
```

- [ ] **Step 6: Update db.spec.ts with situation and thread tests**

Add test cases following the same pattern as combatants:

```typescript
describe('situations table', () => {
  it('adds and retrieves situations for a session', () => {
    const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'prep' })
    db.addSituation(session.id, { name: 'Goblin Ambush', description: 'Goblins attack', situationType: 'combat' })
    db.addSituation(session.id, { name: 'Tavern Talk', description: 'NPC conversation', situationType: 'roleplay' })

    const situations = db.getSituations(session.id)
    expect(situations).toHaveLength(2)
  })
})

describe('threads table', () => {
  it('adds and retrieves threads for a session', () => {
    const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'prep' })
    db.addThread(session.id, { description: 'Find the sword', priority: 'urgent' })

    const threads = db.getThreads(session.id)
    expect(threads).toHaveLength(1)
    expect(threads[0].priority).toBe('urgent')
  })
})
```

- [ ] **Step 7: Run all tests**

```bash
npm run test:run
```

Expected: All tests PASS.

- [ ] **Step 8: Commit**

```bash
git add server/api/ server/utils/dbInstance.ts server/utils/db.ts test/
git commit -m "feat: add session, combat, timeline, situation, and thread API endpoints"
```

---

## Task 9: UI Shell -- Layout, Sidebar, Command Palette

**Files:**
- Create: `layouts/default.vue`
- Create: `components/AppSidebar.vue`
- Create: `components/CommandPalette.vue`
- Create: `components/SlideOver.vue`
- Create: `composables/useCommandPalette.ts`
- Create: `composables/useSlideOver.ts`
- Create: `composables/useApi.ts`
- Create: `pages/index.vue`

- [ ] **Step 1: Create composables**

```typescript
// composables/useApi.ts
export function useApi() {
  return {
    get: <T>(url: string) => $fetch<T>(url),
    post: <T>(url: string, body: unknown) => $fetch<T>(url, { method: 'POST', body }),
    put: <T>(url: string, body: unknown) => $fetch<T>(url, { method: 'PUT', body }),
    del: <T>(url: string, body?: unknown) => $fetch<T>(url, { method: 'DELETE', body }),
  }
}
```

```typescript
// composables/useCommandPalette.ts
export function useCommandPalette() {
  const isOpen = useState('commandPalette', () => false)

  function open() { isOpen.value = true }
  function close() { isOpen.value = false }
  function toggle() { isOpen.value = !isOpen.value }

  return { isOpen, open, close, toggle }
}
```

```typescript
// composables/useSlideOver.ts
interface SlideOverState {
  isOpen: boolean
  entityType: string | null
  entitySlug: string | null
}

export function useSlideOver() {
  const state = useState<SlideOverState>('slideOver', () => ({
    isOpen: false,
    entityType: null,
    entitySlug: null,
  }))

  function open(entityType: string, entitySlug: string) {
    state.value = { isOpen: true, entityType, entitySlug }
  }

  function close() {
    state.value = { isOpen: false, entityType: null, entitySlug: null }
  }

  return { state, open, close }
}
```

- [ ] **Step 2: Create AppSidebar component**

```vue
<!-- components/AppSidebar.vue -->
<script setup lang="ts">
const collapsed = useState('sidebarCollapsed', () => false)

const navItems = [
  { label: 'Dashboard', to: '/', icon: '~' },
  { label: 'Sessions', to: '/sessions', icon: '#' },
  { label: 'NPCs', to: '/world/npc', icon: '&' },
  { label: 'Locations', to: '/world/location', icon: '@' },
  { label: 'Factions', to: '/world/faction', icon: '%' },
  { label: 'Items', to: '/world/item', icon: '*' },
  { label: 'Lore', to: '/world/lore', icon: '?' },
]
</script>

<template>
  <nav class="sidebar" :class="{ collapsed }">
    <div class="sidebar-header">
      <span v-if="!collapsed" class="sidebar-title">DM Tools</span>
      <button class="sidebar-toggle" @click="collapsed = !collapsed">
        {{ collapsed ? '>' : '<' }}
      </button>
    </div>
    <div class="sidebar-nav">
      <NuxtLink
        v-for="item in navItems"
        :key="item.to"
        :to="item.to"
        class="sidebar-item"
      >
        <span class="sidebar-icon">{{ item.icon }}</span>
        <span v-if="!collapsed" class="sidebar-label">{{ item.label }}</span>
      </NuxtLink>
    </div>
  </nav>
</template>

<style scoped>
.sidebar {
  width: 200px;
  background: var(--bg-secondary);
  border-right: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  transition: width 0.2s;
  overflow: hidden;
}
.sidebar.collapsed {
  width: 48px;
}
.sidebar-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px;
  border-bottom: 1px solid var(--border);
}
.sidebar-title {
  font-weight: 600;
  color: var(--accent);
  font-size: 14px;
}
.sidebar-toggle {
  background: none;
  border: none;
  color: var(--text-muted);
  padding: 4px;
  font-size: 12px;
}
.sidebar-nav {
  display: flex;
  flex-direction: column;
  padding: 8px 0;
}
.sidebar-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
  color: var(--text-secondary);
  font-size: 13px;
  text-decoration: none;
  transition: background 0.1s;
}
.sidebar-item:hover {
  background: var(--bg-tertiary);
  color: var(--text-primary);
  text-decoration: none;
}
.sidebar-item.router-link-active {
  color: var(--text-primary);
  background: var(--bg-tertiary);
  border-left: 2px solid var(--accent);
}
.sidebar-icon {
  width: 20px;
  text-align: center;
  flex-shrink: 0;
}
</style>
```

- [ ] **Step 3: Create CommandPalette component**

```vue
<!-- components/CommandPalette.vue -->
<script setup lang="ts">
const { isOpen, close } = useCommandPalette()
const searchQuery = ref('')
const results = ref<Array<{ data: Record<string, unknown>; slug: string; entityType: string }>>([])
const api = useApi()

watch(searchQuery, async (q) => {
  if (q.length < 2) {
    results.value = []
    return
  }
  results.value = await api.get(`/api/vault/search?q=${encodeURIComponent(q)}`)
})

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
    e.preventDefault()
    useCommandPalette().toggle()
  }
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))

const slideOver = useSlideOver()

function selectResult(result: { entityType: string; slug: string }) {
  slideOver.open(result.entityType, result.slug)
  close()
  searchQuery.value = ''
  results.value = []
}
</script>

<template>
  <Teleport to="body">
    <div v-if="isOpen" class="palette-overlay" @click.self="close">
      <div class="palette">
        <input
          v-model="searchQuery"
          class="palette-input"
          placeholder="Search entities..."
          autofocus
          @keydown.escape="close"
        />
        <div v-if="results.length" class="palette-results">
          <div
            v-for="result in results"
            :key="`${result.entityType}-${result.slug}`"
            class="palette-result"
            @click="selectResult(result)"
          >
            <span class="result-type">{{ result.entityType }}</span>
            <span class="result-name">{{ result.data.name }}</span>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.palette-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  justify-content: center;
  padding-top: 20vh;
  z-index: 100;
}
.palette {
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: 12px;
  width: 500px;
  max-height: 400px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
.palette-input {
  padding: 14px 18px;
  border: none;
  border-bottom: 1px solid var(--border);
  border-radius: 12px 12px 0 0;
  font-size: 15px;
  background: var(--bg-secondary);
}
.palette-results {
  overflow-y: auto;
  padding: 6px;
}
.palette-result {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 6px;
  cursor: pointer;
}
.palette-result:hover {
  background: var(--bg-tertiary);
}
.result-type {
  color: var(--accent);
  font-size: 11px;
  text-transform: uppercase;
  width: 60px;
  flex-shrink: 0;
}
.result-name {
  color: var(--text-primary);
  font-size: 14px;
}
</style>
```

- [ ] **Step 4: Create SlideOver component**

```vue
<!-- components/SlideOver.vue -->
<script setup lang="ts">
const { state, close } = useSlideOver()
const entity = ref<{ data: Record<string, unknown>; body: string } | null>(null)
const api = useApi()

watch(() => [state.value.entityType, state.value.entitySlug], async ([type, slug]) => {
  if (type && slug) {
    entity.value = await api.get(`/api/vault/${type}/${slug}`)
  } else {
    entity.value = null
  }
})
</script>

<template>
  <Transition name="slide">
    <div v-if="state.isOpen" class="slideover">
      <div class="slideover-header">
        <span class="slideover-type">{{ state.entityType }}</span>
        <span class="slideover-name">{{ entity?.data?.name ?? '...' }}</span>
        <button class="slideover-close" @click="close">x</button>
      </div>
      <div v-if="entity" class="slideover-body">
        <div class="slideover-fields">
          <div v-for="(value, key) in entity.data" :key="key" class="field">
            <span class="field-key">{{ key }}</span>
            <span class="field-value">{{ value }}</span>
          </div>
        </div>
        <div v-if="entity.body" class="slideover-content">
          {{ entity.body }}
        </div>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.slideover {
  position: fixed;
  right: 0;
  top: 0;
  bottom: 0;
  width: 400px;
  background: var(--bg-secondary);
  border-left: 1px solid var(--border);
  z-index: 50;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
}
.slide-enter-active, .slide-leave-active {
  transition: transform 0.2s;
}
.slide-enter-from, .slide-leave-to {
  transform: translateX(100%);
}
.slideover-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 14px 16px;
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
}
.slideover-type {
  color: var(--accent);
  font-size: 11px;
  text-transform: uppercase;
}
.slideover-name {
  color: var(--text-primary);
  font-weight: 600;
  font-size: 14px;
  flex: 1;
}
.slideover-close {
  background: none;
  border: none;
  color: var(--text-muted);
  font-size: 14px;
  padding: 4px 8px;
}
.slideover-body {
  padding: 16px;
}
.slideover-fields {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 16px;
}
.field {
  display: flex;
  gap: 8px;
}
.field-key {
  color: var(--text-muted);
  font-size: 12px;
  text-transform: uppercase;
  min-width: 80px;
}
.field-value {
  color: var(--text-primary);
  font-size: 13px;
}
.slideover-content {
  color: var(--text-secondary);
  font-size: 13px;
  line-height: 1.7;
  white-space: pre-wrap;
  border-top: 1px solid var(--border);
  padding-top: 16px;
}
</style>
```

- [ ] **Step 5: Create default layout**

```vue
<!-- layouts/default.vue -->
<template>
  <div class="app-layout">
    <AppSidebar />
    <main class="app-main">
      <slot />
    </main>
    <SlideOver />
    <CommandPalette />
  </div>
</template>

<style scoped>
.app-layout {
  display: flex;
  height: 100vh;
  overflow: hidden;
}
.app-main {
  flex: 1;
  overflow-y: auto;
}
</style>
```

- [ ] **Step 6: Create dashboard page**

```vue
<!-- pages/index.vue -->
<script setup lang="ts">
const api = useApi()
const { data: sessions } = await useAsyncData('sessions', () => api.get<Array<{ id: number; vaultSessionSlug: string; phase: string }>>('/api/sessions'))
</script>

<template>
  <div class="dashboard">
    <h1>Campaign Dashboard</h1>
    <div class="section">
      <h2>Sessions</h2>
      <div v-if="sessions?.length">
        <NuxtLink
          v-for="s in sessions"
          :key="s.id"
          :to="`/sessions/${s.id}/${s.phase}`"
          class="session-link"
        >
          {{ s.vaultSessionSlug }} -- {{ s.phase }}
        </NuxtLink>
      </div>
      <p v-else class="empty">No sessions yet. Create one to get started.</p>
      <NuxtLink to="/sessions" class="btn">Manage Sessions</NuxtLink>
    </div>
  </div>
</template>

<style scoped>
.dashboard {
  padding: 32px;
  max-width: 800px;
}
h1 {
  font-size: 24px;
  font-weight: 600;
  margin-bottom: 24px;
  color: var(--accent);
}
h2 {
  font-size: 16px;
  font-weight: 600;
  margin-bottom: 12px;
}
.section {
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 20px;
}
.session-link {
  display: block;
  padding: 8px 12px;
  background: var(--bg-tertiary);
  border-radius: 6px;
  margin-bottom: 6px;
  color: var(--text-primary);
  font-size: 13px;
}
.empty {
  color: var(--text-muted);
  font-size: 13px;
  margin-bottom: 12px;
}
.btn {
  display: inline-block;
  margin-top: 12px;
  padding: 8px 16px;
  background: var(--accent-bg);
  border: 1px solid var(--accent-border);
  border-radius: 6px;
  color: var(--accent);
  font-size: 13px;
}
</style>
```

- [ ] **Step 7: Verify in browser**

```bash
npm run dev
```

Navigate to http://localhost:3000. Expected: Dark themed app with sidebar, dashboard page. Press Cmd+K -- command palette opens. Sidebar collapses when toggle clicked.

- [ ] **Step 8: Commit**

```bash
git add layouts/ components/ composables/ pages/index.vue
git commit -m "feat: add UI shell with sidebar, command palette, and slide-over"
```

---

## Task 10: Session List + Session Phase Pages (Prep/Run/Recap Shells)

**Files:**
- Create: `pages/sessions/index.vue`
- Create: `pages/sessions/[id]/prep.vue`
- Create: `pages/sessions/[id]/run.vue`
- Create: `pages/sessions/[id]/recap.vue`

- [ ] **Step 1: Create session list page**

```vue
<!-- pages/sessions/index.vue -->
<script setup lang="ts">
const api = useApi()
const { data: sessions, refresh } = await useAsyncData('sessions', () =>
  api.get<Array<{ id: number; vaultSessionSlug: string; phase: string; createdAt: string }>>('/api/sessions')
)

const newSlug = ref('')

async function createSession() {
  if (!newSlug.value.trim()) return
  await api.post('/api/sessions', { vaultSessionSlug: newSlug.value.trim() })
  newSlug.value = ''
  refresh()
}
</script>

<template>
  <div class="sessions-page">
    <h1>Sessions</h1>

    <div class="create-form">
      <input v-model="newSlug" placeholder="session-005" @keydown.enter="createSession" />
      <button @click="createSession">New Session</button>
    </div>

    <div class="session-list">
      <NuxtLink
        v-for="s in sessions"
        :key="s.id"
        :to="`/sessions/${s.id}/${s.phase}`"
        class="session-card"
      >
        <div class="session-name">{{ s.vaultSessionSlug }}</div>
        <div class="session-phase">{{ s.phase }}</div>
      </NuxtLink>
      <p v-if="!sessions?.length" class="empty">No sessions yet.</p>
    </div>
  </div>
</template>

<style scoped>
.sessions-page { padding: 32px; max-width: 800px; }
h1 { font-size: 24px; font-weight: 600; margin-bottom: 24px; color: var(--accent); }
.create-form { display: flex; gap: 8px; margin-bottom: 24px; }
.create-form input { flex: 1; }
.create-form button { background: var(--accent-bg); border-color: var(--accent-border); color: var(--accent); }
.session-list { display: flex; flex-direction: column; gap: 8px; }
.session-card { display: flex; justify-content: space-between; align-items: center; padding: 14px 16px; background: var(--bg-secondary); border: 1px solid var(--border); border-radius: 8px; text-decoration: none; }
.session-card:hover { border-color: var(--accent); }
.session-name { color: var(--text-primary); font-weight: 600; }
.session-phase { color: var(--accent); font-size: 12px; text-transform: uppercase; }
.empty { color: var(--text-muted); }
</style>
```

- [ ] **Step 2: Create Prep phase shell**

```vue
<!-- pages/sessions/[id]/prep.vue -->
<script setup lang="ts">
const route = useRoute()
const api = useApi()
const sessionId = Number(route.params.id)

const { data: session } = await useAsyncData(`session-${sessionId}`, () =>
  api.get<Record<string, unknown>>(`/api/sessions/${sessionId}`)
)

async function startSession() {
  await api.put(`/api/sessions/${sessionId}`, { phase: 'run' })
  navigateTo(`/sessions/${sessionId}/run`)
}
</script>

<template>
  <div class="prep-page">
    <div class="phase-header">
      <div>
        <h1>{{ session?.vaultSessionSlug }}</h1>
        <span class="phase-badge prep">Prep</span>
      </div>
      <button class="start-btn" @click="startSession">Start Session &rarr;</button>
    </div>

    <div class="placeholder-section">
      <h2>Last Session Recap</h2>
      <p class="placeholder">Previous session summary will appear here.</p>
    </div>

    <div class="placeholder-section">
      <h2>Open Threads</h2>
      <p class="placeholder">Plot threads carried from previous sessions.</p>
    </div>

    <div class="placeholder-section">
      <h2>Prepared Situations</h2>
      <p class="placeholder">Sandbox-friendly situation cards. Create and link entities.</p>
    </div>

    <div class="placeholder-section ai-placeholder">
      <h2>AI Generation</h2>
      <p class="placeholder">AI-powered content generation -- coming in a future update.</p>
    </div>
  </div>
</template>

<style scoped>
.prep-page { padding: 24px; max-width: 900px; }
.phase-header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 24px; }
h1 { font-size: 20px; font-weight: 600; margin-bottom: 4px; }
.phase-badge { font-size: 11px; text-transform: uppercase; padding: 2px 10px; border-radius: 10px; }
.phase-badge.prep { background: var(--accent-bg); color: var(--accent); }
.start-btn { background: var(--accent-bg); border-color: var(--accent-border); color: var(--accent); padding: 8px 20px; }
.placeholder-section { background: var(--bg-secondary); border: 1px solid var(--border); border-radius: 8px; padding: 20px; margin-bottom: 16px; }
.placeholder-section h2 { font-size: 15px; font-weight: 600; margin-bottom: 8px; }
.placeholder { color: var(--text-muted); font-size: 13px; font-style: italic; }
.ai-placeholder { border-style: dashed; opacity: 0.6; }
</style>
```

- [ ] **Step 3: Create Run phase shell**

```vue
<!-- pages/sessions/[id]/run.vue -->
<script setup lang="ts">
const route = useRoute()
const api = useApi()
const sessionId = Number(route.params.id)

const { data: session } = await useAsyncData(`session-${sessionId}`, () =>
  api.get<Record<string, unknown>>(`/api/sessions/${sessionId}`)
)

async function endSession() {
  await api.put(`/api/sessions/${sessionId}`, { phase: 'recap' })
  navigateTo(`/sessions/${sessionId}/recap`)
}
</script>

<template>
  <div class="run-page">
    <div class="phase-header">
      <div>
        <h1>{{ session?.vaultSessionSlug }}</h1>
        <span class="phase-badge run">Running</span>
      </div>
      <button class="end-btn" @click="endSession">End Session &rarr; Recap</button>
    </div>

    <div class="run-layout">
      <div class="run-main">
        <div class="placeholder-section">
          <h2>Situation Toolkit</h2>
          <p class="placeholder">Your prepared situations as a toolkit. Activate, skip, or improvise.</p>
        </div>
      </div>

      <div class="run-panel">
        <div class="placeholder-section">
          <h2>Timeline</h2>
          <p class="placeholder">Quick-capture buttons and event timeline.</p>
        </div>

        <div class="placeholder-section">
          <h2>Combat</h2>
          <p class="placeholder">Initiative tracker, HP, conditions.</p>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.run-page { padding: 24px; height: 100%; display: flex; flex-direction: column; }
.phase-header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 16px; }
h1 { font-size: 20px; font-weight: 600; margin-bottom: 4px; }
.phase-badge { font-size: 11px; text-transform: uppercase; padding: 2px 10px; border-radius: 10px; }
.phase-badge.run { background: var(--red-bg); color: var(--red); }
.end-btn { background: var(--red-bg); border-color: #3a2828; color: var(--red); padding: 8px 20px; }
.run-layout { display: flex; gap: 16px; flex: 1; min-height: 0; }
.run-main { flex: 1; overflow-y: auto; }
.run-panel { width: 300px; flex-shrink: 0; display: flex; flex-direction: column; gap: 16px; }
.placeholder-section { background: var(--bg-secondary); border: 1px solid var(--border); border-radius: 8px; padding: 20px; }
.placeholder-section h2 { font-size: 15px; font-weight: 600; margin-bottom: 8px; }
.placeholder { color: var(--text-muted); font-size: 13px; font-style: italic; }
</style>
```

- [ ] **Step 4: Create Recap phase shell**

```vue
<!-- pages/sessions/[id]/recap.vue -->
<script setup lang="ts">
const route = useRoute()
const api = useApi()
const sessionId = Number(route.params.id)

const { data: session } = await useAsyncData(`session-${sessionId}`, () =>
  api.get<Record<string, unknown>>(`/api/sessions/${sessionId}`)
)
</script>

<template>
  <div class="recap-page">
    <div class="phase-header">
      <div>
        <h1>{{ session?.vaultSessionSlug }}</h1>
        <span class="phase-badge recap">Recap</span>
      </div>
      <NuxtLink :to="`/sessions/${sessionId}/prep`" class="next-btn">Next Session Prep &rarr;</NuxtLink>
    </div>

    <div class="placeholder-section">
      <h2>Session Summary</h2>
      <p class="placeholder">Write or edit a session summary. AI generation coming in a future update.</p>
    </div>

    <div class="placeholder-section">
      <h2>World State Updates</h2>
      <p class="placeholder">Review entities referenced during play and update their states.</p>
    </div>

    <div class="placeholder-section">
      <h2>Thread Management</h2>
      <p class="placeholder">Resolve completed threads, flag new ones for next session.</p>
    </div>

    <div class="placeholder-section">
      <h2>Save to Vault</h2>
      <p class="placeholder">Save the session record to the Obsidian vault.</p>
    </div>
  </div>
</template>

<style scoped>
.recap-page { padding: 24px; max-width: 900px; }
.phase-header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 24px; }
h1 { font-size: 20px; font-weight: 600; margin-bottom: 4px; }
.phase-badge { font-size: 11px; text-transform: uppercase; padding: 2px 10px; border-radius: 10px; }
.phase-badge.recap { background: var(--purple-bg); color: var(--purple); }
.next-btn { background: var(--accent-bg); border: 1px solid var(--accent-border); color: var(--accent); padding: 8px 20px; border-radius: 6px; font-size: 13px; display: inline-block; }
.placeholder-section { background: var(--bg-secondary); border: 1px solid var(--border); border-radius: 8px; padding: 20px; margin-bottom: 16px; }
.placeholder-section h2 { font-size: 15px; font-weight: 600; margin-bottom: 8px; }
.placeholder { color: var(--text-muted); font-size: 13px; font-style: italic; }
</style>
```

- [ ] **Step 5: Verify the full session flow in browser**

```bash
npm run dev
```

1. Go to http://localhost:3000/sessions
2. Create a session with slug "session-001"
3. Click it -- should go to prep phase
4. Click "Start Session" -- should go to run phase
5. Click "End Session" -- should go to recap phase
6. Press Cmd+K -- command palette opens

Expected: Full session lifecycle navigation works. All three phases render with placeholder sections. Dark theme consistent.

- [ ] **Step 6: Commit**

```bash
git add pages/
git commit -m "feat: add session list and prep/run/recap phase pages"
```

---

## Task 11: Entity List + Detail Pages

**Files:**
- Create: `pages/world/[type]/index.vue`
- Create: `pages/world/[type]/[slug].vue`
- Create: `components/EntityCard.vue`

- [ ] **Step 1: Create EntityCard component**

```vue
<!-- components/EntityCard.vue -->
<script setup lang="ts">
defineProps<{
  entityType: string
  slug: string
  data: Record<string, unknown>
}>()

const slideOver = useSlideOver()
</script>

<template>
  <div class="entity-card" @click="slideOver.open(entityType, slug)">
    <div class="entity-header">
      <span class="entity-type">{{ entityType }}</span>
      <span v-if="data.status" class="entity-status">{{ data.status }}</span>
    </div>
    <div class="entity-name">{{ data.name }}</div>
    <div v-if="data.tags && (data.tags as string[]).length" class="entity-tags">
      <span v-for="tag in (data.tags as string[])" :key="tag" class="tag">{{ tag }}</span>
    </div>
  </div>
</template>

<style scoped>
.entity-card {
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 12px 14px;
  cursor: pointer;
  transition: border-color 0.1s;
}
.entity-card:hover { border-color: var(--accent); }
.entity-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px; }
.entity-type { color: var(--accent); font-size: 10px; text-transform: uppercase; letter-spacing: 0.5px; }
.entity-status { font-size: 10px; color: var(--text-muted); }
.entity-name { color: var(--text-primary); font-size: 14px; font-weight: 600; margin-bottom: 6px; }
.entity-tags { display: flex; gap: 4px; flex-wrap: wrap; }
.tag { background: var(--bg-tertiary); color: var(--text-secondary); font-size: 10px; padding: 2px 8px; border-radius: 8px; }
</style>
```

- [ ] **Step 2: Create entity list page**

```vue
<!-- pages/world/[type]/index.vue -->
<script setup lang="ts">
const route = useRoute()
const api = useApi()
const entityType = route.params.type as string

const { data: entities } = await useAsyncData(`entities-${entityType}`, () =>
  api.get<Array<{ data: Record<string, unknown>; slug: string }>>(`/api/vault/entities?type=${entityType}`)
)

const typeLabels: Record<string, string> = {
  npc: 'NPCs',
  location: 'Locations',
  faction: 'Factions',
  item: 'Items',
  lore: 'Lore',
}
</script>

<template>
  <div class="entity-list-page">
    <h1>{{ typeLabels[entityType] ?? entityType }}</h1>

    <div v-if="entities?.length" class="entity-grid">
      <EntityCard
        v-for="e in entities"
        :key="e.slug"
        :entity-type="entityType"
        :slug="e.slug"
        :data="e.data"
      />
    </div>
    <p v-else class="empty">No {{ typeLabels[entityType]?.toLowerCase() ?? 'entities' }} yet.</p>
  </div>
</template>

<style scoped>
.entity-list-page { padding: 32px; max-width: 1000px; }
h1 { font-size: 24px; font-weight: 600; margin-bottom: 24px; color: var(--accent); }
.entity-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 12px; }
.empty { color: var(--text-muted); font-size: 13px; }
</style>
```

- [ ] **Step 3: Create entity detail page**

```vue
<!-- pages/world/[type]/[slug].vue -->
<script setup lang="ts">
const route = useRoute()
const api = useApi()
const entityType = route.params.type as string
const slug = route.params.slug as string

const { data: entity } = await useAsyncData(`entity-${entityType}-${slug}`, () =>
  api.get<{ data: Record<string, unknown>; body: string; slug: string }>(`/api/vault/${entityType}/${slug}`)
)
</script>

<template>
  <div class="entity-detail">
    <NuxtLink :to="`/world/${entityType}`" class="back-link">&larr; Back to list</NuxtLink>

    <div v-if="entity" class="entity-content">
      <div class="entity-header">
        <span class="entity-type">{{ entityType }}</span>
        <h1>{{ entity.data.name }}</h1>
      </div>

      <div class="fields">
        <div v-for="(value, key) in entity.data" :key="key" class="field">
          <span class="field-key">{{ key }}</span>
          <span class="field-value">{{ Array.isArray(value) ? value.join(', ') : value }}</span>
        </div>
      </div>

      <div v-if="entity.body" class="body-content">
        {{ entity.body }}
      </div>
    </div>
  </div>
</template>

<style scoped>
.entity-detail { padding: 32px; max-width: 800px; }
.back-link { color: var(--text-muted); font-size: 13px; display: block; margin-bottom: 16px; }
.entity-header { margin-bottom: 20px; }
.entity-type { color: var(--accent); font-size: 11px; text-transform: uppercase; }
h1 { font-size: 24px; font-weight: 600; }
.fields { background: var(--bg-secondary); border: 1px solid var(--border); border-radius: 8px; padding: 16px; margin-bottom: 20px; display: flex; flex-direction: column; gap: 10px; }
.field { display: flex; gap: 12px; }
.field-key { color: var(--text-muted); font-size: 12px; text-transform: uppercase; min-width: 100px; }
.field-value { color: var(--text-primary); font-size: 13px; }
.body-content { color: var(--text-secondary); font-size: 14px; line-height: 1.7; white-space: pre-wrap; background: var(--bg-secondary); border: 1px solid var(--border); border-radius: 8px; padding: 20px; }
</style>
```

- [ ] **Step 4: Verify in browser**

Create a test NPC in the vault manually to verify:

```bash
mkdir -p campaign-vault/world/npcs
cat > campaign-vault/world/npcs/goblin-king.md << 'EOF'
---
type: npc
name: Goblin King
tags:
  - villain
  - boss
status: alive
location: "[[Thornfield Village]]"
race: Goblinoid
role: Villain
disposition: hostile
---

The self-proclaimed ruler of the goblin warrens beneath Thornfield Village.
EOF
```

Navigate to http://localhost:3000/world/npc. Expected: Goblin King entity card appears. Click it -- slide-over opens with details. Click the card to go to the detail page.

- [ ] **Step 5: Commit**

```bash
git add pages/world/ components/EntityCard.vue
git commit -m "feat: add entity list and detail pages with card component"
```

---

## Task 12: Final Integration Verification

- [ ] **Step 1: Run all tests**

```bash
npm run test:run
```

Expected: All tests pass.

- [ ] **Step 2: Full flow smoke test in browser**

```bash
npm run dev
```

Walk through the complete flow:

1. Dashboard shows at `/`
2. Navigate to Sessions, create "session-001"
3. Enter Prep phase -- see placeholder sections
4. Click "Start Session" -- transitions to Run phase
5. Click "End Session" -- transitions to Recap phase
6. Navigate to World > NPCs -- see entity list
7. Click entity -- slide-over opens
8. Press Cmd+K -- search palette opens, search for "goblin"
9. Sidebar collapses and expands

- [ ] **Step 3: Commit any fixes**

If anything needed fixing during the smoke test, commit those fixes:

```bash
git add -A
git commit -m "fix: address integration issues from smoke test"
```

- [ ] **Step 4: Final commit -- tag foundation complete**

```bash
git tag v0.1.0-foundation
```
