# Player Characters Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add `pc` as a first-class vault entity type with a party roster panel in the sidebar and a compact reference strip on the Run page.

**Architecture:** `pc` entities live as markdown files at `{vaultSubPath}/world/characters/`. They plug into all existing entity workflows (timeline tagging, wikilinks, entity picker, recap) with no new API routes. A `usePartyRoster` composable drives both the sidebar section and the Run page party strip, which read from the vault entity API. AI context injection prepends party data to every `buildPrompt` call.

**Tech Stack:** Nuxt 3, Vue 3, better-sqlite3, gray-matter, Vitest, Lucide icons (`@lucide/vue`)

## Global Constraints

- No new API routes -- existing `/api/vault/entities`, `/api/vault/resolve/[slug]`, and `/api/vault/{type}/{slug}` routes handle `pc` once registered
- Vault entity CRUD pages (`/world/[type]/`) are generic and handle `pc` for free -- only `typeLabels`, `typeFields`, and `subtitleFields` records need updating
- UI must use Clean Slate tokens: `var(--accent)`, `var(--text-muted)`, `var(--border)`, `var(--bg-sidebar)` etc. No card boxing -- open copper-themed treatments only
- All DB calls use `better-sqlite3` synchronous API (no async DB calls)
- Run: `npm run test:run` for unit tests, `npm run dev` for manual browser testing

---

### Task 1: Register `pc` entity type

**Files:**
- Modify: `server/utils/entityTypes.ts`
- Modify: `assets/css/main.css`
- Modify: `composables/useEntityColor.ts`
- Modify: `types/entities.ts`
- Create: `test/unit/server/entityTypes.spec.ts`

**Interfaces:**
- Produces: `ENTITY_TYPES` array includes `'pc'`; `DEFAULT_ENTITY_PATHS.pc === 'world/characters'`; `useEntityColor('pc')` returns `{ color: 'var(--entity-pc)', bg: 'var(--entity-pc-bg)' }`; `ENTITY_TYPE_ICONS.pc` is `UserRound`

- [ ] **Step 1: Write the failing test**

Create `test/unit/server/entityTypes.spec.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { ENTITY_TYPES, DEFAULT_ENTITY_PATHS } from '~/server/utils/entityTypes'

describe('entityTypes', () => {
  it('includes pc type mapped to world/characters', () => {
    expect(ENTITY_TYPES).toContain('pc')
    expect(DEFAULT_ENTITY_PATHS.pc).toBe('world/characters')
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

```bash
npx vitest run test/unit/server/entityTypes.spec.ts
```

Expected: FAIL -- "expected [] to include 'pc'"

- [ ] **Step 3: Register `pc` in `server/utils/entityTypes.ts`**

```ts
export const DEFAULT_ENTITY_PATHS: Record<string, string> = {
  npc: 'world/npcs',
  location: 'world/locations',
  faction: 'world/factions',
  item: 'world/items',
  lore: 'world/lore',
  scene: 'world/scenes',
  session: 'sessions',
  pc: 'world/characters',
}

export const ENTITY_TYPES = Object.keys(DEFAULT_ENTITY_PATHS)
```

- [ ] **Step 4: Add CSS color tokens to `assets/css/main.css`**

After the `--entity-scene-bg` line (currently line 50), add:

```css
  --entity-pc: #6b8fa8;
  --entity-pc-bg: #6b8fa815;
```

- [ ] **Step 5: Add `pc` to `composables/useEntityColor.ts`**

```ts
const ENTITY_COLORS: Record<string, { color: string; bg: string }> = {
  npc: { color: 'var(--entity-npc)', bg: 'var(--entity-npc-bg)' },
  location: { color: 'var(--entity-location)', bg: 'var(--entity-location-bg)' },
  faction: { color: 'var(--entity-faction)', bg: 'var(--entity-faction-bg)' },
  item: { color: 'var(--entity-item)', bg: 'var(--entity-item-bg)' },
  lore: { color: 'var(--entity-lore)', bg: 'var(--entity-lore-bg)' },
  scene: { color: 'var(--entity-scene)', bg: 'var(--entity-scene-bg)' },
  pc: { color: 'var(--entity-pc)', bg: 'var(--entity-pc-bg)' },
}
```

- [ ] **Step 6: Add `pc` icon to `types/entities.ts`**

```ts
import type { FunctionalComponent } from 'vue'
import { Users, MapPin, Shield, Sword, ScrollText, Clapperboard, UserRound } from '@lucide/vue'

export interface VaultScene {
  data: Record<string, unknown>
  body: string
  slug: string
}

export interface ResolvedEntity {
  data: Record<string, unknown>
  slug: string
  type: string
}

export const ENTITY_TYPE_ICONS: Record<string, FunctionalComponent> = {
  npc: Users,
  location: MapPin,
  faction: Shield,
  item: Sword,
  lore: ScrollText,
  scene: Clapperboard,
  pc: UserRound,
}

export const SCENE_TYPE_COLORS: Record<string, string> = {
  roleplay: '#508a70',
  social: '#508a70',
  combat: '#c85060',
  exploration: '#c89064',
  puzzle: '#9080b8',
  travel: '#5a9aaa',
}
```

- [ ] **Step 7: Run test to verify it passes**

```bash
npx vitest run test/unit/server/entityTypes.spec.ts
```

Expected: PASS

- [ ] **Step 8: Commit**

```bash
git add server/utils/entityTypes.ts assets/css/main.css composables/useEntityColor.ts types/entities.ts test/unit/server/entityTypes.spec.ts
git commit -m "feat: register pc as vault entity type with color token and icon"
```

---

### Task 2: PC entity form fields

**Files:**
- Modify: `pages/world/[type]/new.vue`
- Modify: `pages/world/[type]/[slug].vue`

**Interfaces:**
- Consumes: `ENTITY_TYPES` includes `'pc'` (Task 1)
- Produces: `/world/pc/new` renders PC-specific form fields; `/world/pc/{slug}` shows PC subtitle and metadata correctly

- [ ] **Step 1: Update `FieldDef` and add PC fields to `pages/world/[type]/new.vue`**

In the `<script setup>` section, update the `FieldDef` interface to add `number` type, add `pc` to `typeLabels`, add `pc` to `typeFields`, and coerce number fields in `create()`:

```ts
const typeLabels: Record<string, string> = {
  npc: 'NPC',
  location: 'Location',
  faction: 'Faction',
  item: 'Item',
  lore: 'Lore',
  scene: 'Scene',
  pc: 'PC',
}

interface FieldDef {
  key: string
  label: string
  type: 'text' | 'select' | 'tags' | 'number'
  options?: string[]
  placeholder?: string
}

const typeFields: Record<string, FieldDef[]> = {
  location: [
    { key: 'region', label: 'Region', type: 'text', placeholder: 'e.g. Northern Plains' },
    { key: 'locationType', label: 'Type', type: 'select', options: ['city', 'town', 'village', 'dungeon', 'wilderness', 'landmark', 'other'] },
    { key: 'status', label: 'Status', type: 'select', options: ['active', 'ruined', 'hidden', 'contested'] },
  ],
  npc: [
    { key: 'role', label: 'Role', type: 'text', placeholder: 'e.g. Blacksmith, Quest Giver' },
    { key: 'location', label: 'Location', type: 'text', placeholder: 'e.g. Thornfield Village' },
    { key: 'status', label: 'Status', type: 'select', options: ['alive', 'dead', 'missing', 'unknown'] },
  ],
  faction: [
    { key: 'factionType', label: 'Type', type: 'text', placeholder: 'e.g. Guild, Military, Religious' },
    { key: 'status', label: 'Status', type: 'select', options: ['active', 'disbanded', 'secret', 'rising'] },
  ],
  item: [
    { key: 'itemType', label: 'Type', type: 'text', placeholder: 'e.g. Weapon, Potion, Artifact' },
    { key: 'rarity', label: 'Rarity', type: 'select', options: ['common', 'uncommon', 'rare', 'very rare', 'legendary'] },
  ],
  lore: [
    { key: 'category', label: 'Category', type: 'text', placeholder: 'e.g. History, Religion, Magic' },
  ],
  scene: [
    { key: 'sceneType', label: 'Scene Type', type: 'select', options: ['combat', 'social', 'exploration', 'puzzle', 'roleplay', 'travel'] },
  ],
  pc: [
    { key: 'player', label: 'Player', type: 'text', placeholder: 'Real player name' },
    { key: 'class', label: 'Class', type: 'text', placeholder: 'e.g. Fighter, Rogue' },
    { key: 'level', label: 'Level', type: 'number', placeholder: '1' },
    { key: 'max_hp', label: 'Max HP', type: 'number', placeholder: '10' },
    { key: 'notes', label: 'Notes', type: 'text', placeholder: 'Key facts, hooks...' },
  ],
}
```

Update `create()` to coerce number fields -- replace the field loop:

```ts
for (const field of fields) {
  const val = fieldValues.value[field.key]?.trim()
  if (val) {
    data[field.key] = field.type === 'number' ? Number(val) : val
  }
}
```

- [ ] **Step 2: Add number input rendering to the template in `new.vue`**

Replace the current field rendering block:

```html
<div v-for="field in fields" :key="field.key" class="form-group">
  <label :for="field.key">{{ field.label }}</label>
  <select
    v-if="field.type === 'select'"
    :id="field.key"
    v-model="fieldValues[field.key]"
  >
    <option value="">-- Select --</option>
    <option v-for="opt in field.options" :key="opt" :value="opt">{{ opt }}</option>
  </select>
  <input
    v-else-if="field.type === 'number'"
    :id="field.key"
    v-model="fieldValues[field.key]"
    type="number"
    min="0"
    :placeholder="field.placeholder"
  />
  <input
    v-else
    :id="field.key"
    v-model="fieldValues[field.key]"
    :placeholder="field.placeholder"
  />
</div>
```

- [ ] **Step 3: Update `pages/world/[type]/[slug].vue`**

Add `pc` to `typeLabels` and `subtitleFields`:

```ts
const typeLabels: Record<string, string> = {
  npc: 'NPC',
  location: 'Location',
  faction: 'Faction',
  item: 'Item',
  lore: 'Lore',
  scene: 'Scene',
  pc: 'PC',
}

const subtitleFields: Record<string, string[]> = {
  npc: ['role', 'race'],
  location: ['type', 'region'],
  faction: ['factionType'],
  item: ['type', 'rarity'],
  lore: ['category'],
  scene: ['sceneType'],
  pc: ['player', 'class'],
}
```

- [ ] **Step 4: Smoke test in browser**

```bash
npm run dev
```

1. Navigate to `/world/pc/new`
2. Confirm the form shows: Name (large input), Player, Class, Level (number), Max HP (number), Notes, Tags, Description, Create/Cancel
3. Create a test PC: name "Aria Sunforge", player "Jesse", class "Fighter", level 5, max_hp 45
4. Confirm redirect to `/world/pc/aria-sunforge`
5. On the detail page, confirm subtitle shows "Jesse · Fighter" and metadata shows level, max_hp
6. Navigate to `/world/pc` and confirm the PC appears in the list

- [ ] **Step 5: Commit**

```bash
git add pages/world/\[type\]/new.vue pages/world/\[type\]/\[slug\].vue
git commit -m "feat: add pc form fields and detail view support"
```

---

### Task 3: Party roster composable and sidebar section

**Files:**
- Create: `composables/usePartyRoster.ts`
- Modify: `components/AppSidebar.vue`

**Interfaces:**
- Consumes: `GET /api/vault/entities?type=pc` returns `Array<{ data: Record<string, unknown>; slug: string; entityType: string }>`
- Produces: `usePartyRoster()` returns `{ pcs: Ref<Array<{ data: Record<string, unknown>; slug: string }>>, refresh: () => Promise<void> }`; AppSidebar shows a "Party" section listing PCs by name + class

- [ ] **Step 1: Create `composables/usePartyRoster.ts`**

```ts
export function usePartyRoster() {
  const api = useApi()
  const pcs = ref<Array<{ data: Record<string, unknown>; slug: string }>>([])

  async function refresh() {
    try {
      pcs.value = await api.get<Array<{ data: Record<string, unknown>; slug: string }>>('/api/vault/entities?type=pc')
    } catch {
      pcs.value = []
    }
  }

  return { pcs, refresh }
}
```

- [ ] **Step 2: Add Party section to `components/AppSidebar.vue` script**

Add `UserRound` to the import list at the top of `<script setup>`:

```ts
import {
  LayoutDashboard, BookOpen, Users, MapPin, Shield, Sword, ScrollText,
  Settings, ChevronLeft, ChevronRight, ChevronUp, ChevronDown, Plus,
  Clapperboard, Globe, UserRound,
} from '@lucide/vue'
```

Add the party data fetch after the existing `useAsyncData` calls:

```ts
const { data: partyPcs } = await useAsyncData('sidebar-party', () =>
  api.get<Array<{ data: Record<string, unknown>; slug: string }>>('/api/vault/entities?type=pc'),
  { default: () => [] }
)
```

- [ ] **Step 3: Add Party section to the `AppSidebar.vue` template**

Insert the Party section inside `<div class="sidebar-nav">`, between the `topNavItems` loop and the World group `<template v-if="!collapsed">` block:

```html
<!-- Party section -->
<template v-if="!collapsed && partyPcs?.length">
  <div class="sidebar-section-label">Party</div>
  <NuxtLink
    v-for="pc in partyPcs"
    :key="pc.slug"
    :to="`/world/pc/${pc.slug}`"
    class="sidebar-item sidebar-item--nested"
  >
    <UserRound :size="16" class="sidebar-icon" :style="{ color: 'var(--entity-pc)' }" />
    <span class="sidebar-label">
      {{ pc.data.name ?? pc.slug }}
      <span v-if="pc.data.class" class="pc-class">{{ pc.data.class }}</span>
    </span>
  </NuxtLink>
</template>
```

- [ ] **Step 4: Add Party section CSS to `AppSidebar.vue` `<style scoped>`**

```css
.sidebar-section-label {
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: 1px;
  color: var(--accent);
  padding: 10px 14px 2px;
  font-weight: 600;
}
.pc-class {
  color: var(--text-muted);
  font-size: 11px;
  margin-left: 4px;
}
```

- [ ] **Step 5: Smoke test in browser**

```bash
npm run dev
```

1. Confirm the sidebar shows a "Party" section above "World" when PCs exist
2. Confirm each PC shows name + class in muted text
3. Confirm clicking a PC navigates to its entity page
4. Confirm the section is absent when no PCs exist
5. Confirm collapsed sidebar hides the section (icons-only mode is unaffected)

- [ ] **Step 6: Commit**

```bash
git add composables/usePartyRoster.ts components/AppSidebar.vue
git commit -m "feat: add party roster composable and sidebar party section"
```

---

### Task 4: Run phase party strip

**Files:**
- Modify: `pages/sessions/[id]/run.vue`

**Interfaces:**
- Consumes: `usePartyRoster()` from Task 3; `useSlideOver()` -- `open(entityType: string, entitySlug: string)`
- Produces: Collapsible party strip at top of Run page, each PC chip opens entity slide-over

- [ ] **Step 1: Add `ChevronDown`, `ChevronUp`, and party state to `run.vue` script**

Update the import at the top of `<script setup>`:

```ts
import { Clapperboard, Swords, Clock, ChevronDown, ChevronUp } from '@lucide/vue'
```

Add party composable and collapse state after the existing composable calls (after the `useBeats` line):

```ts
const { pcs: partyPcs, refresh: refreshParty } = usePartyRoster()
const partyCollapsed = ref(false)
```

Add `refreshParty()` to the `onMounted` Promise.all call:

```ts
onMounted(async () => {
  await Promise.all([
    refreshTimeline(),
    refreshCombat(),
    refreshScene(),
    refreshFlow(),
    refreshParty(),
  ])
  if (activeSceneSlug.value) {
    await refreshBeats()
  }
  await loadFlowSceneData()
  startClock()
})
```

- [ ] **Step 2: Add party strip to `run.vue` template**

Insert before `<div class="run-layout">`:

```html
<div v-if="partyPcs.length" class="party-strip">
  <button class="party-strip-toggle" @click="partyCollapsed = !partyCollapsed">
    <span class="party-strip-label">Party</span>
    <component :is="partyCollapsed ? ChevronDown : ChevronUp" :size="12" />
  </button>
  <div v-if="!partyCollapsed" class="party-chips">
    <button
      v-for="pc in partyPcs"
      :key="pc.slug"
      class="party-chip"
      @click="slideOver.open('pc', pc.slug)"
    >
      <span class="party-chip-name">{{ pc.data.name ?? pc.slug }}</span>
      <span class="party-chip-meta">
        {{ pc.data.class }}<template v-if="pc.data.max_hp"> &middot; {{ pc.data.max_hp }} HP</template>
      </span>
    </button>
  </div>
</div>
```

- [ ] **Step 3: Add party strip CSS to `run.vue` `<style scoped>`**

```css
.party-strip {
  display: flex;
  align-items: flex-start;
  gap: 16px;
  padding: 8px 20px;
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
}

.party-strip-toggle {
  display: flex;
  align-items: center;
  gap: 5px;
  background: none;
  border: none;
  color: var(--accent);
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: 1px;
  font-weight: 600;
  cursor: pointer;
  padding: 4px 0;
  flex-shrink: 0;
  font-family: inherit;
}

.party-strip-label { line-height: 1; }

.party-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  flex: 1;
}

.party-chip {
  display: flex;
  flex-direction: column;
  background: none;
  border: none;
  border-bottom: 1px solid rgba(107, 143, 168, 0.3);
  color: var(--text-primary);
  cursor: pointer;
  padding: 2px 6px;
  text-align: left;
  transition: border-bottom-color var(--transition-fast);
  font-family: inherit;
}

.party-chip:hover { border-bottom-color: var(--entity-pc); }
.party-chip-name { font-size: 12px; font-weight: 500; }
.party-chip-meta { font-size: 10px; color: var(--text-muted); }
```

- [ ] **Step 4: Smoke test in browser**

```bash
npm run dev
```

1. Open a session in Run phase
2. Confirm the party strip appears above the Scene/Combat tabs when PCs exist
3. Confirm each chip shows name + class + HP
4. Click a PC chip -- confirm the slide-over opens showing the PC entity
5. Click the "Party" toggle -- confirm the chips collapse; click again to expand
6. Confirm the strip is absent when no PCs exist in the campaign

- [ ] **Step 5: Commit**

```bash
git add pages/sessions/\[id\]/run.vue
git commit -m "feat: add party strip to run phase with slide-over reference"
```

---

### Task 5: AI context injection

**Files:**
- Modify: `server/utils/aiSessionManager.ts`
- Modify: `server/api/ai/chat.post.ts`
- Create: `test/unit/server/aiSessionManager.spec.ts`

**Interfaces:**
- Consumes: `vault.listEntities('pc')` returns `Array<{ data: Record<string, unknown>; slug: string }>`
- Produces: `formatPartyRoster(party: PartyMember[]): string`; `buildPrompt` accepts optional `partyRoster?: PartyMember[]` and prepends party block when provided

- [ ] **Step 1: Write failing tests**

Create `test/unit/server/aiSessionManager.spec.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { formatPartyRoster } from '~/server/utils/aiSessionManager'

describe('formatPartyRoster', () => {
  it('returns empty string for empty party', () => {
    expect(formatPartyRoster([])).toBe('')
  })

  it('formats a full party member', () => {
    const result = formatPartyRoster([{
      name: 'Aria Sunforge',
      player: 'Jesse',
      class: 'Fighter',
      level: 5,
      max_hp: 45,
      notes: 'Has the Sunstone',
    }])
    expect(result).toContain('## Party')
    expect(result).toContain('Aria Sunforge, Fighter, Level 5, 45 HP')
    expect(result).toContain('[Player: Jesse]')
    expect(result).toContain('Has the Sunstone')
  })

  it('omits missing optional fields', () => {
    const result = formatPartyRoster([{ name: 'Brom' }])
    expect(result).toContain('- Brom')
    expect(result).not.toContain('[Player:')
    expect(result).not.toContain('undefined')
    expect(result).not.toContain('null')
  })

  it('formats multiple party members', () => {
    const result = formatPartyRoster([
      { name: 'Aria', class: 'Fighter' },
      { name: 'Brom', class: 'Rogue' },
    ])
    expect(result).toContain('- Aria, Fighter')
    expect(result).toContain('- Brom, Rogue')
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
npx vitest run test/unit/server/aiSessionManager.spec.ts
```

Expected: FAIL -- "formatPartyRoster is not a function" (or named export not found)

- [ ] **Step 3: Add `PartyMember`, `formatPartyRoster`, and update `buildPrompt` in `server/utils/aiSessionManager.ts`**

Add after the imports at the top:

```ts
export interface PartyMember {
  name: string
  player?: string
  class?: string
  level?: number
  max_hp?: number
  notes?: string
}

export function formatPartyRoster(party: PartyMember[]): string {
  if (!party.length) return ''
  const lines = party.map(pc => {
    const parts: string[] = [pc.name]
    if (pc.class) parts.push(pc.class)
    if (pc.level) parts.push(`Level ${pc.level}`)
    if (pc.max_hp) parts.push(`${pc.max_hp} HP`)
    let line = `- ${parts.join(', ')}`
    if (pc.player) line += ` [Player: ${pc.player}]`
    if (pc.notes) line += ` -- ${pc.notes}`
    return line
  })
  return `## Party\n${lines.join('\n')}`
}
```

Update the `buildPrompt` signature and body:

```ts
export function buildPrompt(opts: {
  templateId?: string
  userInput: string
  campaignName: string
  partyRoster?: PartyMember[]
  fileContext?: { id: string; filename: string; path: string; type: FileCategory }
}): string {
  const tplId = opts.templateId || 'freeform'
  const tpl = loadTemplate(tplId, PROMPTS_DIR)
  let prompt = populateTemplate(tpl.body, {
    campaign_name: opts.campaignName,
    user_input: opts.userInput,
  })
  if (opts.partyRoster?.length) {
    const rosterBlock = formatPartyRoster(opts.partyRoster)
    prompt = `${rosterBlock}\n\n${prompt}`
  }
  prompt += `\n\nIMPORTANT: When writing wikilinks in entity bodies or frontmatter, always use the entity's display name, NOT the slug. For example, write [[Mother Tusk]] not [[mother-tusk]], and [[Icewind Dale]] not [[icewind-dale]]. The slug field is only used for API routing -- wikilinks must use the human-readable name to match the filename in the vault.`
  if (opts.fileContext) {
    const { id, filename, path, type } = opts.fileContext
    if (type === 'image') {
      prompt += `\n\n[Attached image: "${filename}" at ${path} (upload ID: ${id}). You can reference this ID in attachImage.sourceId when proposing entity updates.]`
    } else if (type === 'pdf') {
      prompt += `\n\n[Attached PDF: "${filename}" at ${path} (upload ID: ${id}). Read this file to answer the user's question.]`
    } else {
      prompt += `\n\n[Attached file: "${filename}" at ${path} (upload ID: ${id}). Read this file to answer the user's question.]`
    }
  }
  return prompt
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
npx vitest run test/unit/server/aiSessionManager.spec.ts
```

Expected: PASS

- [ ] **Step 5: Fetch party roster and pass to `buildPrompt` in `server/api/ai/chat.post.ts`**

```ts
import type { Database } from '~/server/utils/db'
import type { Campaign } from '~/server/utils/appDb'
import type { VaultService } from '~/server/utils/vault'
import { startSession, getActiveSession, buildPrompt, sendSessionMessage, getFileCategory, type PartyMember } from '~/server/utils/aiSessionManager'
import { uploadManager } from '~/server/api/ai/upload.post'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const campaign = event.context.campaign as Campaign
  const vault = event.context.vault as VaultService
  const body = await readBody(event)
  const { conversationId, message, templateId, fileId, imageId } = body

  if (!conversationId || !message) {
    throw createError({ statusCode: 400, statusMessage: 'Missing required fields: conversationId, message' })
  }

  const conversation = db.ai.getConversation(conversationId)
  if (!conversation) {
    throw createError({ statusCode: 404, statusMessage: `Conversation not found: ${conversationId}` })
  }

  let active = getActiveSession(campaign.slug)

  if (!active || active.conversationId !== conversationId) {
    active = startSession({
      campaignSlug: campaign.slug,
      conversationId,
      resumeSessionId: conversation.cliSessionId || undefined,
    })
  }

  let fileContext: { id: string; filename: string; path: string; type: 'image' | 'pdf' | 'text' } | undefined

  const uploadId = fileId || imageId
  if (uploadId) {
    const resolved = uploadManager.resolve(uploadId)
    if (!resolved) {
      throw createError({ statusCode: 400, statusMessage: 'File not found or expired' })
    }
    fileContext = {
      id: uploadId,
      filename: resolved.path.split('/').pop() || 'file',
      path: resolved.path,
      type: getFileCategory(resolved.mimeType),
    }
  }

  let partyRoster: PartyMember[] = []
  try {
    const pcs = await vault.listEntities('pc')
    partyRoster = pcs.map(pc => ({
      name: String(pc.data.name ?? pc.slug),
      player: pc.data.player ? String(pc.data.player) : undefined,
      class: pc.data.class ? String(pc.data.class) : undefined,
      level: pc.data.level != null ? Number(pc.data.level) : undefined,
      max_hp: pc.data.max_hp != null ? Number(pc.data.max_hp) : undefined,
      notes: pc.data.notes ? String(pc.data.notes) : undefined,
    }))
  } catch {
    // no pc entities yet
  }

  const prompt = buildPrompt({
    templateId,
    userInput: message,
    campaignName: campaign.name,
    partyRoster,
    fileContext,
  })

  sendSessionMessage(active, prompt)
  db.ai.touchConversation(conversationId)

  return { success: true }
})
```

- [ ] **Step 6: Run all tests**

```bash
npm run test:run
```

Expected: all tests PASS

- [ ] **Step 7: Smoke test AI injection in browser**

```bash
npm run dev
```

1. Ensure at least one PC exists in the campaign
2. Open any AI chat (Quill, content generation)
3. Send a message like "Who is in the party?"
4. Confirm the AI response correctly names the PCs with their classes

- [ ] **Step 8: Commit**

```bash
git add server/utils/aiSessionManager.ts server/api/ai/chat.post.ts test/unit/server/aiSessionManager.spec.ts
git commit -m "feat: inject party roster into AI prompt context"
```
