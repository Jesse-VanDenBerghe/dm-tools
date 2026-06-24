# Sessions List Redesign — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign the sessions list page with four distinct zones (Running, Ready to Run, In Preparation, Archive), remove manual slug entry from session creation, add drag-to-reorder for prep/ready sessions, and introduce a `ready` phase with a title field in the recap.

**Architecture:** The DB layer gains four new columns on the sessions table (`sort_order`, `session_number`, `run_started_at`, `title`) and a dedicated `startSession` method that assigns the session number and enforces the one-running-session constraint. The sessions list page is a full rewrite using native HTML5 drag events for reordering; a new `PATCH /api/sessions/reorder` endpoint persists the new order. `PhaseNav` gains the `ready` state and routes the → `run` transition through `POST /api/sessions/[id]/start`.

**Tech Stack:** Nuxt 3, Nitro server routes, Vue 3 Composition API, better-sqlite3 (synchronous), Vitest

## Global Constraints

- Use better-sqlite3 synchronous API throughout — no `await` on DB calls
- Server routes receive `event.context.db` (campaign DB), `event.context.vault`, `event.context.campaign` via middleware
- Phase values: `'prep' | 'ready' | 'run' | 'recap' | 'finished'` — `ready` is the only addition
- Vault slug is renamed only at finish — never during prep or ready
- No new npm dependencies
- Test file for DB: `test/unit/server/db.spec.ts` — use `createDatabase(':memory:')`, close in `afterEach`

---

### Task 1: DB schema migrations + updated Session model

**Files:**
- Modify: `server/utils/db.ts`
- Modify: `test/unit/server/db.spec.ts`

**Interfaces:**
- Produces: Updated `Session` interface — adds `sortOrder: number`, `sessionNumber: number | null`, `runStartedAt: string | null`, `title: string | null`; `phase` gains `'ready'`
- Produces: `db.createSession(input?: { vaultSessionSlug?: string; phase?: string }): Session` — `vaultSessionSlug` optional; auto-generates `session-{id}` if omitted; existing callers passing a slug still work
- Produces: `db.startSession(id: number): Session` — assigns `sessionNumber`, stamps `runStartedAt`, throws `'A session is already running'` if another session is in `run` phase
- Produces: `db.reorderSessions(orderedIds: number[]): void` — sets `sort_order = index` for each id in the array
- Produces: `db.updateSessionTitle(id: number, title: string | null): void`
- Produces: `db.updateVaultSlug(id: number, slug: string): void`
- Produces: `db.listSessions(): Session[]` — prep/ready sorted by `sort_order ASC, id ASC`; all others sorted by `run_started_at DESC, id DESC`

- [ ] **Step 1: Write failing tests**

Add to the `'sessions table'` describe block in `test/unit/server/db.spec.ts`:

```ts
it('auto-generates vault slug as session-{id} when none provided', () => {
  const session = db.createSession()
  expect(session.vaultSessionSlug).toBe(`session-${session.id}`)
  expect(session.phase).toBe('prep')
  expect(typeof session.sortOrder).toBe('number')
})

it('assigns incrementing sort_order to new sessions', () => {
  const a = db.createSession()
  const b = db.createSession()
  expect(b.sortOrder).toBeGreaterThan(a.sortOrder)
})

it('starts a session: assigns session_number 1 and stamps run_started_at', () => {
  const s = db.createSession()
  const started = db.startSession(s.id)
  expect(started.phase).toBe('run')
  expect(started.sessionNumber).toBe(1)
  expect(started.runStartedAt).toBeTruthy()
})

it('startSession increments session_number for each subsequent run', () => {
  const a = db.createSession()
  db.startSession(a.id)
  db.updateSessionPhase(a.id, 'finished')
  const b = db.createSession()
  const started = db.startSession(b.id)
  expect(started.sessionNumber).toBe(2)
})

it('startSession throws if another session is already running', () => {
  const a = db.createSession()
  db.startSession(a.id)
  const b = db.createSession()
  expect(() => db.startSession(b.id)).toThrow('A session is already running')
})

it('reorderSessions sets sort_order by position in array', () => {
  const a = db.createSession()
  const b = db.createSession()
  const c = db.createSession()
  db.reorderSessions([c.id, a.id, b.id])
  const list = db.listSessions()
  const prepIds = list.filter(s => s.phase === 'prep').map(s => s.id)
  expect(prepIds).toEqual([c.id, a.id, b.id])
})

it('updateSessionTitle sets and clears title', () => {
  const s = db.createSession()
  db.updateSessionTitle(s.id, 'The Siege of Emberfall')
  expect(db.getSession(s.id)!.title).toBe('The Siege of Emberfall')
  db.updateSessionTitle(s.id, null)
  expect(db.getSession(s.id)!.title).toBeNull()
})

it('updateVaultSlug changes vault_session_slug', () => {
  const s = db.createSession()
  db.updateVaultSlug(s.id, 'session-3-the-siege-of-emberfall')
  expect(db.getSession(s.id)!.vaultSessionSlug).toBe('session-3-the-siege-of-emberfall')
})

it('listSessions returns prep before archive, prep sorted by sort_order', () => {
  const a = db.createSession()
  const b = db.createSession()
  db.startSession(a.id) // a is now 'run'
  const list = db.listSessions()
  // b (prep) comes before a (run)
  expect(list[0].id).toBe(b.id)
  expect(list[1].id).toBe(a.id)
})
```

- [ ] **Step 2: Run to confirm all new tests fail**

```bash
npx vitest run test/unit/server/db.spec.ts
```

Expected: ~9 failures — "db.createSession is not a function" or missing fields, depending on current state.

- [ ] **Step 3: Update the Session interface in server/utils/db.ts**

Replace the existing `Session` interface (lines 3–9):

```ts
export interface Session {
  id: number
  vaultSessionSlug: string
  phase: 'prep' | 'ready' | 'run' | 'recap' | 'finished'
  activeSceneSlug: string | null
  sortOrder: number
  sessionNumber: number | null
  runStartedAt: string | null
  title: string | null
  createdAt: string
}
```

- [ ] **Step 4: Update the Database interface**

Replace in `server/utils/db.ts`:

```ts
  createSession(input: { vaultSessionSlug: string; phase: string }): Session
  getSession(id: number): Session | undefined
  updateSessionPhase(id: number, phase: string): void
  listSessions(): Session[]
```

With:

```ts
  createSession(input?: { vaultSessionSlug?: string; phase?: string }): Session
  getSession(id: number): Session | undefined
  updateSessionPhase(id: number, phase: string): void
  startSession(id: number): Session
  reorderSessions(orderedIds: number[]): void
  updateSessionTitle(id: number, title: string | null): void
  updateVaultSlug(id: number, slug: string): void
  listSessions(): Session[]
```

- [ ] **Step 5: Add ALTER TABLE migrations**

In `server/utils/db.ts`, after the existing `active_scene_slug` migration block (the `if (!sessionCols.some(c => c.name === 'active_scene_slug'))` block), add:

```ts
  if (!sessionCols.some(c => c.name === 'sort_order')) {
    sqlite.exec('ALTER TABLE sessions ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0')
  }
  if (!sessionCols.some(c => c.name === 'session_number')) {
    sqlite.exec('ALTER TABLE sessions ADD COLUMN session_number INTEGER')
  }
  if (!sessionCols.some(c => c.name === 'run_started_at')) {
    sqlite.exec('ALTER TABLE sessions ADD COLUMN run_started_at TEXT')
  }
  if (!sessionCols.some(c => c.name === 'title')) {
    sqlite.exec('ALTER TABLE sessions ADD COLUMN title TEXT')
  }
```

- [ ] **Step 6: Update mapSession**

Replace the existing `mapSession` function body:

```ts
  function mapSession(row: Record<string, unknown>): Session {
    return {
      id: row.id as number,
      vaultSessionSlug: row.vault_session_slug as string,
      phase: row.phase as Session['phase'],
      activeSceneSlug: (row.active_scene_slug as string) ?? null,
      sortOrder: (row.sort_order as number) ?? 0,
      sessionNumber: (row.session_number as number) ?? null,
      runStartedAt: (row.run_started_at as string) ?? null,
      title: (row.title as string) ?? null,
      createdAt: row.created_at as string,
    }
  }
```

- [ ] **Step 7: Update createSession and add new methods in the db object**

Replace the existing `createSession` implementation and `listSessions` implementation, and add the four new methods. In the `db` object literal:

```ts
    createSession(input = {}) {
      const { vaultSessionSlug, phase = 'prep' } = input
      const { m } = sqlite.prepare(
        "SELECT COALESCE(MAX(sort_order), -1) as m FROM sessions WHERE phase IN ('prep', 'ready')"
      ).get() as { m: number }
      const result = sqlite.prepare(
        'INSERT INTO sessions (vault_session_slug, phase, sort_order) VALUES (?, ?, ?)'
      ).run(vaultSessionSlug ?? '_tmp', phase, m + 1)
      const id = result.lastInsertRowid as number
      if (!vaultSessionSlug) {
        sqlite.prepare('UPDATE sessions SET vault_session_slug = ? WHERE id = ?').run(`session-${id}`, id)
      }
      return mapSession(sqlite.prepare('SELECT * FROM sessions WHERE id = ?').get(id) as Record<string, unknown>)
    },

    startSession(id) {
      const running = sqlite.prepare("SELECT id FROM sessions WHERE phase = 'run'").get()
      if (running) throw new Error('A session is already running')
      const { maxNum } = sqlite.prepare(
        'SELECT COALESCE(MAX(session_number), 0) as maxNum FROM sessions'
      ).get() as { maxNum: number }
      sqlite.prepare(
        "UPDATE sessions SET phase = 'run', run_started_at = datetime('now'), session_number = ? WHERE id = ?"
      ).run(maxNum + 1, id)
      return mapSession(sqlite.prepare('SELECT * FROM sessions WHERE id = ?').get(id) as Record<string, unknown>)
    },

    reorderSessions(orderedIds) {
      const update = sqlite.prepare('UPDATE sessions SET sort_order = ? WHERE id = ?')
      sqlite.transaction((ids: number[]) => {
        ids.forEach((sessionId, index) => update.run(index, sessionId))
      })(orderedIds)
    },

    updateSessionTitle(id, title) {
      sqlite.prepare('UPDATE sessions SET title = ? WHERE id = ?').run(title, id)
    },

    updateVaultSlug(id, slug) {
      sqlite.prepare('UPDATE sessions SET vault_session_slug = ? WHERE id = ?').run(slug, id)
    },

    listSessions() {
      const prepRows = sqlite.prepare(
        "SELECT * FROM sessions WHERE phase IN ('prep', 'ready') ORDER BY sort_order ASC, id ASC"
      ).all() as Record<string, unknown>[]
      const archiveRows = sqlite.prepare(
        "SELECT * FROM sessions WHERE phase NOT IN ('prep', 'ready') ORDER BY run_started_at DESC, id DESC"
      ).all() as Record<string, unknown>[]
      return [...prepRows, ...archiveRows].map(mapSession)
    },
```

- [ ] **Step 8: Run all DB tests**

```bash
npx vitest run test/unit/server/db.spec.ts
```

Expected: all tests pass.

- [ ] **Step 9: Commit**

```bash
git add server/utils/db.ts test/unit/server/db.spec.ts
git commit -m "feat: add sort_order, session_number, run_started_at, title to sessions DB"
```

---

### Task 2: New and updated API endpoints

**Files:**
- Modify: `server/api/sessions/index.post.ts`
- Create: `server/api/sessions/[id]/start.post.ts`
- Create: `server/api/sessions/[id]/mark-ready.post.ts`
- Create: `server/api/sessions/[id]/mark-prep.post.ts`
- Create: `server/api/sessions/reorder.patch.ts`
- Modify: `server/api/sessions/[id].put.ts`
- Modify: `server/api/sessions/[id]/finish.post.ts`

**Interfaces:**
- Consumes: `db.createSession()`, `db.startSession()`, `db.reorderSessions()`, `db.updateSessionTitle()`, `db.updateVaultSlug()` from Task 1
- Produces: `POST /api/sessions` — no body required, returns `Session`
- Produces: `POST /api/sessions/:id/start` — returns `Session`, or 409 if another session is running
- Produces: `POST /api/sessions/:id/mark-ready` — returns `Session` (phase must be `prep`)
- Produces: `POST /api/sessions/:id/mark-prep` — returns `Session` (phase must be `ready`)
- Produces: `PATCH /api/sessions/reorder` — body `{ orderedIds: number[] }`, returns `{ ok: true }`
- Produces: `PUT /api/sessions/:id` — accepts optional `{ phase?, title? }` body

- [ ] **Step 1: Update POST /api/sessions**

Replace the entire contents of `server/api/sessions/index.post.ts`:

```ts
import type { Database } from '~/server/utils/db'

export default defineEventHandler((event) => {
  const db = event.context.db as Database
  return db.createSession()
})
```

- [ ] **Step 2: Create POST /api/sessions/[id]/start**

Create `server/api/sessions/[id]/start.post.ts`:

```ts
import type { Database } from '~/server/utils/db'

export default defineEventHandler((event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))

  const session = db.getSession(id)
  if (!session) {
    throw createError({ statusCode: 404, statusMessage: `Session not found: ${id}` })
  }
  if (session.phase !== 'prep' && session.phase !== 'ready') {
    throw createError({ statusCode: 400, statusMessage: 'Session must be in prep or ready phase to start' })
  }

  try {
    return db.startSession(id)
  } catch (e: unknown) {
    throw createError({ statusCode: 409, statusMessage: (e as Error).message })
  }
})
```

- [ ] **Step 3: Create POST /api/sessions/[id]/mark-ready**

Create `server/api/sessions/[id]/mark-ready.post.ts`:

```ts
import type { Database } from '~/server/utils/db'

export default defineEventHandler((event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))

  const session = db.getSession(id)
  if (!session) {
    throw createError({ statusCode: 404, statusMessage: `Session not found: ${id}` })
  }
  if (session.phase !== 'prep') {
    throw createError({ statusCode: 400, statusMessage: 'Session must be in prep phase' })
  }

  db.updateSessionPhase(id, 'ready')
  return db.getSession(id)
})
```

- [ ] **Step 4: Create POST /api/sessions/[id]/mark-prep**

Create `server/api/sessions/[id]/mark-prep.post.ts`:

```ts
import type { Database } from '~/server/utils/db'

export default defineEventHandler((event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))

  const session = db.getSession(id)
  if (!session) {
    throw createError({ statusCode: 404, statusMessage: `Session not found: ${id}` })
  }
  if (session.phase !== 'ready') {
    throw createError({ statusCode: 400, statusMessage: 'Session must be in ready phase' })
  }

  db.updateSessionPhase(id, 'prep')
  return db.getSession(id)
})
```

- [ ] **Step 5: Create PATCH /api/sessions/reorder**

Create `server/api/sessions/reorder.patch.ts`:

```ts
import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const body = await readBody(event)
  const { orderedIds } = body

  if (!Array.isArray(orderedIds) || orderedIds.some((id: unknown) => typeof id !== 'number')) {
    throw createError({ statusCode: 400, statusMessage: 'orderedIds must be an array of numbers' })
  }

  db.reorderSessions(orderedIds)
  return { ok: true }
})
```

- [ ] **Step 6: Update PUT /api/sessions/[id] to accept title**

Replace the entire contents of `server/api/sessions/[id].put.ts`:

```ts
import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))

  const session = db.getSession(id)
  if (!session) {
    throw createError({ statusCode: 404, statusMessage: `Session not found: ${id}` })
  }

  const body = await readBody(event)
  const { phase, title } = body

  if (phase) db.updateSessionPhase(id, phase)
  if (title !== undefined) db.updateSessionTitle(id, title)

  return db.getSession(id)
})
```

- [ ] **Step 7: Update POST /api/sessions/[id]/finish to rename vault file when title is set**

Replace the entire contents of `server/api/sessions/[id]/finish.post.ts`:

```ts
import type { Database } from '~/server/utils/db'
import type { VaultService } from '~/server/utils/vault'

function slugify(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const vault = event.context.vault as VaultService
  const id = Number(getRouterParam(event, 'id'))

  const session = db.getSession(id)
  if (!session) {
    throw createError({ statusCode: 404, statusMessage: `Session not found: ${id}` })
  }

  const recap = db.getSessionRecap(id)
  const timeline = db.getTimelineEvents(id)
  const activeEvents = timeline.filter(e => !e.deleted)

  const timelineLines = activeEvents.map((e) => {
    const time = e.createdAt ? new Date(e.createdAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) : ''
    const text = e.editedContent ?? e.content
    const entityLinks = db.getTimelineEventEntities(e.id)
    const wikilinks = entityLinks.map(el => `[[${el.entitySlug}]]`).join(' ')
    return `- [${time}] ${text}${wikilinks ? ' ' + wikilinks : ''}`
  })

  const sections = [
    '## Recap\n',
    recap?.playerRecap ?? '_No recap written._',
    '\n## State\n',
    recap?.stateSnapshot ?? '_No state snapshot._',
    '\n## Timeline\n',
    ...timelineLines,
  ]

  const newSlug = (session.title && session.sessionNumber)
    ? `session-${session.sessionNumber}-${slugify(session.title)}`
    : session.vaultSessionSlug

  const frontmatter: Record<string, unknown> = {
    session: id,
    date: new Date().toISOString().split('T')[0],
    status: 'finished',
  }
  if (session.title) frontmatter.title = session.title

  await vault.writeSessionFile(newSlug, frontmatter, sections.join('\n'))

  if (newSlug !== session.vaultSessionSlug) {
    db.updateVaultSlug(id, newSlug)
  }

  db.finishSession(id)

  return { ok: true }
})
```

- [ ] **Step 8: Run tests to confirm no regressions**

```bash
npx vitest run
```

Expected: all tests pass.

- [ ] **Step 9: Commit**

```bash
git add server/api/sessions/index.post.ts \
        server/api/sessions/reorder.patch.ts \
        "server/api/sessions/[id]/start.post.ts" \
        "server/api/sessions/[id]/mark-ready.post.ts" \
        "server/api/sessions/[id]/mark-prep.post.ts" \
        "server/api/sessions/[id].put.ts" \
        "server/api/sessions/[id]/finish.post.ts"
git commit -m "feat: add start, mark-ready, mark-prep, reorder session endpoints"
```

---

### Task 3: Sessions list page rewrite + PhaseNav update

**Files:**
- Modify: `pages/sessions/index.vue` (full rewrite)
- Modify: `components/PhaseNav.vue`

**Interfaces:**
- Consumes: `GET /api/sessions` → `Session[]` — now includes `sortOrder`, `sessionNumber`, `runStartedAt`, `title`
- Consumes: `POST /api/sessions` (no body)
- Consumes: `POST /api/sessions/:id/mark-ready`, `POST /api/sessions/:id/mark-prep`
- Consumes: `PATCH /api/sessions/reorder` with `{ orderedIds: number[] }`
- Consumes: `POST /api/sessions/:id/start` from PhaseNav when navigating to `run`

- [ ] **Step 1: Rewrite pages/sessions/index.vue**

Replace the entire file:

```vue
<script setup lang="ts">
import type { Session } from '~/server/utils/db'

const api = useApi()
const router = useRouter()

const { data: sessions, refresh } = await useAsyncData('sessions', () =>
  api.get<Session[]>('/api/sessions')
)

const running = computed(() => sessions.value?.find(s => s.phase === 'run') ?? null)
const ready = computed(() => sessions.value?.filter(s => s.phase === 'ready') ?? [])
const prep = computed(() => sessions.value?.filter(s => s.phase === 'prep') ?? [])
const archive = computed(() =>
  sessions.value?.filter(s => s.phase === 'recap' || s.phase === 'finished') ?? []
)

async function createSession() {
  await api.post('/api/sessions', {})
  refresh()
}

function navigateTo(s: Session) {
  const phase = s.phase === 'ready' ? 'prep' : s.phase
  router.push(`/sessions/${s.id}/${phase}`)
}

async function markReady(s: Session, e: MouseEvent) {
  e.stopPropagation()
  await api.post(`/api/sessions/${s.id}/mark-ready`, {})
  refresh()
}

async function markPrep(s: Session, e: MouseEvent) {
  e.stopPropagation()
  await api.post(`/api/sessions/${s.id}/mark-prep`, {})
  refresh()
}

// --- Drag-to-reorder ---
const draggedId = ref<number | null>(null)
const dragOverId = ref<number | null>(null)

function onDragStart(id: number) {
  draggedId.value = id
}

function onDragOver(id: number, e: DragEvent) {
  e.preventDefault()
  dragOverId.value = id
}

function onDragEnd() {
  draggedId.value = null
  dragOverId.value = null
}

async function onDrop(targetId: number, zone: 'ready' | 'prep') {
  if (draggedId.value === null || draggedId.value === targetId) {
    draggedId.value = null
    dragOverId.value = null
    return
  }
  const zoneItems = zone === 'ready' ? ready.value : prep.value
  const fromIndex = zoneItems.findIndex(s => s.id === draggedId.value)
  const toIndex = zoneItems.findIndex(s => s.id === targetId)
  if (fromIndex === -1) {
    draggedId.value = null
    dragOverId.value = null
    return
  }
  const reordered = [...zoneItems]
  const [moved] = reordered.splice(fromIndex, 1)
  reordered.splice(toIndex, 0, moved)
  draggedId.value = null
  dragOverId.value = null
  await api.patch('/api/sessions/reorder', { orderedIds: reordered.map(s => s.id) })
  refresh()
}

function displayName(s: Session): string {
  return s.title ?? ''
}

function formatDate(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso.includes('T') ? iso : iso + 'Z')
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}
</script>

<template>
  <div class="sessions-page">
    <Teleport to="#page-title">
      <h1 class="topbar-h1">Sessions</h1>
    </Teleport>

    <div class="page-actions">
      <button class="new-btn" @click="createSession">+ New Session</button>
    </div>

    <!-- RUNNING -->
    <template v-if="running">
      <div class="section-head">
        <span class="section-label">Running</span>
        <div class="section-line" />
      </div>
      <div class="row row--run" @click="navigateTo(running)">
        <span class="row-num run-num">{{ running.sessionNumber }}</span>
        <span class="row-name">{{ displayName(running) || running.vaultSessionSlug }}</span>
        <span class="phase-badge badge-run">Running</span>
      </div>
    </template>

    <!-- READY TO RUN -->
    <template v-if="ready.length">
      <div class="section-head">
        <span class="section-label">Ready to Run</span>
        <div class="section-line" />
      </div>
      <div
        v-for="s in ready"
        :key="s.id"
        class="row row--ready"
        :class="{ 'drag-over': dragOverId === s.id }"
        draggable="true"
        @click="navigateTo(s)"
        @dragstart="onDragStart(s.id)"
        @dragover="onDragOver(s.id, $event)"
        @dragend="onDragEnd"
        @drop="onDrop(s.id, 'ready')"
      >
        <span class="drag-grip"><span /><span /><span /></span>
        <span class="row-name" :class="{ dim: !s.title }">
          {{ displayName(s) || 'Untitled Session' }}
        </span>
        <span class="phase-badge badge-ready">Ready</span>
        <button class="row-action" @click="markPrep(s, $event)">Back to prep</button>
      </div>
    </template>

    <!-- IN PREPARATION -->
    <div class="section-head">
      <span class="section-label">In Preparation</span>
      <div class="section-line" />
    </div>
    <template v-if="prep.length">
      <div
        v-for="s in prep"
        :key="s.id"
        class="row"
        :class="{ 'drag-over': dragOverId === s.id }"
        draggable="true"
        @click="navigateTo(s)"
        @dragstart="onDragStart(s.id)"
        @dragover="onDragOver(s.id, $event)"
        @dragend="onDragEnd"
        @drop="onDrop(s.id, 'prep')"
      >
        <span class="drag-grip"><span /><span /><span /></span>
        <span class="row-name dim">{{ displayName(s) || 'Untitled Session' }}</span>
        <span class="phase-badge badge-prep">Prep</span>
        <button class="row-action" @click="markReady(s, $event)">Mark ready</button>
      </div>
    </template>
    <div v-else class="empty-state">
      No sessions in preparation — click New Session to start one.
    </div>

    <!-- ARCHIVE -->
    <div class="section-head">
      <span class="section-label">Archive</span>
      <div class="section-line" />
    </div>
    <template v-if="archive.length">
      <div
        v-for="s in archive"
        :key="s.id"
        class="row"
        @click="navigateTo(s)"
      >
        <span class="row-num">{{ s.sessionNumber }}</span>
        <span class="row-name dim">{{ displayName(s) || s.vaultSessionSlug }}</span>
        <span
          class="phase-badge"
          :class="s.phase === 'recap' ? 'badge-recap' : 'badge-finished'"
        >
          {{ s.phase === 'recap' ? 'Recap' : 'Finished' }}
        </span>
        <span class="row-date">{{ formatDate(s.runStartedAt) }}</span>
      </div>
    </template>
    <div v-else class="empty-state">No sessions played yet.</div>
  </div>
</template>

<style scoped>
.sessions-page {
  padding: 28px 32px;
  max-width: 700px;
}

.topbar-h1 {
  font-family: var(--font-display);
  font-size: 20px;
  font-weight: 400;
  color: var(--accent);
  margin: 0;
}

.page-actions {
  display: flex;
  justify-content: flex-end;
  margin-bottom: 20px;
}

.new-btn {
  font-size: 12px;
  color: var(--accent);
  background: var(--accent-bg);
  border: 1px solid var(--accent-border);
  border-radius: var(--radius-md);
  padding: 6px 14px;
  font-weight: 500;
  transition: border-color var(--transition-fast), background var(--transition-fast);
}
.new-btn:hover {
  border-color: var(--accent);
  background: rgba(208, 152, 92, 0.14);
}

.section-head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 18px;
  margin-bottom: 4px;
}
.section-head:first-of-type { margin-top: 0; }

.section-label {
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 1.1px;
  text-transform: uppercase;
  color: var(--text-muted);
  white-space: nowrap;
}

.section-line {
  flex: 1;
  height: 1px;
  background: var(--border);
}

/* Open rows — no card border, no background fill */
.row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 4px 8px 2px;
  border-left: 2px solid transparent;
  cursor: pointer;
  transition: background var(--transition-fast), border-color var(--transition-fast);
}
.row + .row {
  border-top: 1px solid rgba(30, 48, 64, 0.5);
}
.row:hover { background: rgba(255, 255, 255, 0.02); }
.row:hover .row-action { opacity: 1; }

.row--run {
  border-left-color: var(--green);
  background: rgba(80, 138, 112, 0.04);
}
.row--run:hover { background: rgba(80, 138, 112, 0.08); }

.row--ready {
  border-left-color: rgba(208, 152, 92, 0.5);
  background: rgba(208, 152, 92, 0.03);
}
.row--ready:hover { background: rgba(208, 152, 92, 0.06); }

.row.drag-over {
  background: rgba(208, 152, 92, 0.08);
  border-top-color: var(--accent-border);
}

.drag-grip {
  display: inline-flex;
  flex-direction: column;
  gap: 2.5px;
  padding: 2px 1px;
  flex-shrink: 0;
  opacity: 0.3;
  cursor: grab;
}
.drag-grip span {
  display: block;
  width: 9px;
  height: 1.5px;
  background: var(--text-secondary);
  border-radius: 1px;
}
.row:hover .drag-grip { opacity: 0.65; }

.row-num {
  font-size: 10px;
  font-weight: 700;
  color: var(--text-muted);
  min-width: 20px;
  text-align: right;
  flex-shrink: 0;
}
.run-num { color: var(--green); }

.row-name {
  flex: 1;
  font-size: 13px;
  color: var(--text-primary);
  font-family: var(--font-display);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.row-name.dim {
  color: var(--text-secondary);
  font-style: italic;
}

.row-date {
  font-size: 10px;
  color: var(--text-muted);
  white-space: nowrap;
}

.row-action {
  font-size: 9px;
  color: var(--text-muted);
  background: transparent;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  padding: 2px 8px;
  cursor: pointer;
  white-space: nowrap;
  opacity: 0;
  transition: opacity var(--transition-fast), border-color var(--transition-fast), color var(--transition-fast);
  font-family: inherit;
}
.row-action:hover {
  border-color: var(--accent-border);
  color: var(--accent);
}

.phase-badge {
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.4px;
  text-transform: uppercase;
  padding: 2px 7px;
  border-radius: 3px;
  white-space: nowrap;
  flex-shrink: 0;
}
.badge-prep     { color: var(--blue);        background: var(--blue-bg); }
.badge-ready    { color: var(--accent);      background: var(--accent-bg); }
.badge-run      { color: var(--green);       background: var(--green-bg); }
.badge-recap    { color: var(--orange);      background: var(--orange-bg); }
.badge-finished { color: var(--text-muted);  background: transparent; }

.empty-state {
  padding: 16px 4px;
  color: var(--text-muted);
  font-size: 12px;
  font-style: italic;
}
</style>
```

- [ ] **Step 2: Update PhaseNav.vue**

Replace the entire contents of `components/PhaseNav.vue`:

```vue
<script setup lang="ts">
import { ChevronRight } from '@lucide/vue'

const props = defineProps<{
  sessionId: number
  currentPhase: string
}>()

const api = useApi()
const router = useRouter()

const allPhases = ['prep', 'ready', 'run', 'recap', 'finished'] as const
const phases = computed(() =>
  props.currentPhase === 'finished' ? allPhases : allPhases.slice(0, 4)
)

const startError = ref('')

async function goToPhase(phase: string) {
  if (phase === props.currentPhase) return
  startError.value = ''
  if (phase === 'run') {
    try {
      await api.post(`/api/sessions/${props.sessionId}/start`, {})
    } catch (e: unknown) {
      startError.value = (e as { statusMessage?: string }).statusMessage ?? 'Could not start session'
      return
    }
  } else {
    await api.put(`/api/sessions/${props.sessionId}`, { phase })
  }
  router.push(`/sessions/${props.sessionId}/${phase}`)
}
</script>

<template>
  <div class="phase-nav">
    <template v-for="(phase, i) in phases" :key="phase">
      <ChevronRight v-if="i > 0" :size="12" class="phase-sep" />
      <button
        class="phase-tab"
        :class="{ active: phase === currentPhase }"
        @click="goToPhase(phase)"
      >
        {{ phase.charAt(0).toUpperCase() + phase.slice(1) }}
      </button>
    </template>
  </div>
  <span v-if="startError" class="start-error">{{ startError }}</span>
</template>

<style scoped>
.phase-nav { display: flex; align-items: center; gap: 4px; }
.phase-tab {
  font-size: 9px; font-weight: 600; color: var(--text-muted);
  text-transform: uppercase; letter-spacing: 1.5px;
  background: none; border: none; cursor: pointer; padding: 4px 10px;
  border-radius: var(--radius-sm);
  transition: color var(--transition-fast), background var(--transition-fast);
}
.phase-tab:hover { color: var(--text-primary); background: var(--bg-hover); }
.phase-tab.active {
  color: var(--bg-primary); background: var(--accent);
  cursor: default;
}
.phase-sep { color: var(--text-muted); flex-shrink: 0; }
.start-error { font-size: 11px; color: var(--red); margin-left: 8px; }
</style>
```

- [ ] **Step 3: Start dev server and verify the sessions list visually**

```bash
npm run dev
```

Open http://localhost:3000/sessions. Check:
- No text input visible — only a "+ New Session" button in the top-right area
- Clicking the button adds an "Untitled Session" row to "In Preparation"
- "Mark ready" action appears on hover over prep rows, moves the row to "Ready to Run"
- "Back to prep" appears on hover over ready rows, moves it back
- Clicking a row navigates to the session's phase view
- Drag handles are visible on hover; dragging a prep row reorders the list
- The "Running" section only appears when a session is in `run` phase

- [ ] **Step 4: Commit**

```bash
git add "pages/sessions/index.vue" "components/PhaseNav.vue"
git commit -m "feat: rewrite sessions list with four zones and drag-to-reorder"
```

---

### Task 4: Session title field in recap summary + AI title suggestion

**Files:**
- Modify: `composables/useRecapSummary.ts`
- Modify: `components/RecapSummaryStep.vue`
- Create: `server/api/sessions/[id]/recap/suggest-title.post.ts`

**Interfaces:**
- Consumes: `PUT /api/sessions/:id` with `{ title: string | null }` from Task 2
- Consumes: `GET /api/sessions/:id` → `Session` (which now has `title: string | null`)
- Produces: `title: Ref<string>`, `isSuggestingTitle: Ref<boolean>`, `saveTitle(): Promise<void>`, `suggestTitle(): Promise<void>` — added to `useRecapSummary` return value
- Produces: `POST /api/sessions/:id/recap/suggest-title` → `{ title: string }`

- [ ] **Step 1: Update useRecapSummary.ts**

Replace the entire contents of `composables/useRecapSummary.ts`:

```ts
import type { SessionRecap, Session } from '~/server/utils/db'

export function useRecapSummary(sessionId: number) {
  const api = useApi()
  const playerRecap = ref('')
  const stateSnapshot = ref('')
  const title = ref('')
  const isGenerating = ref(false)
  const isSuggestingTitle = ref(false)

  async function load() {
    const [recap, session] = await Promise.all([
      api.get<SessionRecap>(`/api/sessions/${sessionId}/recap`),
      api.get<Session>(`/api/sessions/${sessionId}`),
    ])
    playerRecap.value = recap.playerRecap ?? ''
    stateSnapshot.value = recap.stateSnapshot ?? ''
    title.value = session.title ?? ''
  }

  async function save() {
    await api.put(`/api/sessions/${sessionId}/recap`, {
      playerRecap: playerRecap.value,
      stateSnapshot: stateSnapshot.value,
    })
  }

  async function saveTitle() {
    await api.put(`/api/sessions/${sessionId}`, { title: title.value || null })
  }

  async function suggestTitle() {
    isSuggestingTitle.value = true
    try {
      const result = await api.post<{ title: string }>(
        `/api/sessions/${sessionId}/recap/suggest-title`,
        {}
      )
      title.value = result.title
      await saveTitle()
    } finally {
      isSuggestingTitle.value = false
    }
  }

  async function generateAll() {
    isGenerating.value = true
    try {
      const result = await api.post<{ playerRecap: string; stateSnapshot: string }>(
        `/api/sessions/${sessionId}/recap/generate`,
        {}
      )
      playerRecap.value = result.playerRecap
      stateSnapshot.value = result.stateSnapshot
      await save()
    } finally {
      isGenerating.value = false
    }
  }

  async function refineSection(section: 'playerRecap' | 'stateSnapshot', instruction: string) {
    isGenerating.value = true
    try {
      const currentText = section === 'playerRecap' ? playerRecap.value : stateSnapshot.value
      const result = await api.post<{ text: string }>(
        `/api/sessions/${sessionId}/recap/refine`,
        { section, currentText, instruction }
      )
      if (section === 'playerRecap') playerRecap.value = result.text
      else stateSnapshot.value = result.text
      await save()
    } finally {
      isGenerating.value = false
    }
  }

  return {
    playerRecap, stateSnapshot, title,
    isGenerating, isSuggestingTitle,
    load, save, saveTitle, suggestTitle, generateAll, refineSection,
  }
}
```

- [ ] **Step 2: Update RecapSummaryStep.vue script section**

In `components/RecapSummaryStep.vue`, replace the `<script setup>` block:

```ts
import { Sparkles, WandSparkles, Loader2 } from '@lucide/vue'

const props = defineProps<{ sessionId: number }>()

const {
  playerRecap, stateSnapshot, title,
  isGenerating, isSuggestingTitle,
  load, save, saveTitle, suggestTitle, generateAll, refineSection,
} = useRecapSummary(props.sessionId)

const { events, refresh: refreshTimeline } = useRecapTimeline(props.sessionId)

onMounted(async () => {
  await Promise.all([load(), refreshTimeline()])
})

const timelineExpanded = ref(false)
const activeEvents = computed(() => events.value.filter(e => !e.deleted))

function formatTime(dateStr: string): string {
  const d = new Date(dateStr + 'Z')
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

const refineOpen = ref<'playerRecap' | 'stateSnapshot' | null>(null)
const refineInstruction = ref('')

function openRefine(section: 'playerRecap' | 'stateSnapshot') {
  refineOpen.value = section
  refineInstruction.value = ''
}

function closeRefine() {
  refineOpen.value = null
  refineInstruction.value = ''
}

async function submitRefine(section: 'playerRecap' | 'stateSnapshot') {
  const instruction = refineInstruction.value.trim()
  if (!instruction) return
  await refineSection(section, instruction)
  closeRefine()
}

function onRefineKeydown(e: KeyboardEvent, section: 'playerRecap' | 'stateSnapshot') {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    submitRefine(section)
  } else if (e.key === 'Escape') {
    closeRefine()
  }
}
```

- [ ] **Step 3: Add title section to RecapSummaryStep.vue template**

In the `<template>`, add this block immediately before the `<!-- Generate all button -->` comment:

```html
<!-- Session title -->
<div class="title-section">
  <div class="section-header">
    <span class="section-title">Session Title</span>
    <span class="section-badge title-badge">names the vault file on finish</span>
    <button
      class="refine-trigger"
      :disabled="isGenerating || isSuggestingTitle"
      @click="suggestTitle()"
    >
      <Loader2 v-if="isSuggestingTitle" :size="12" class="spin" />
      <Sparkles v-else :size="12" />
      {{ isSuggestingTitle ? 'Suggesting...' : 'Suggest' }}
    </button>
  </div>
  <input
    v-model="title"
    class="title-input"
    placeholder="e.g. The Siege of Emberfall (optional)"
    :disabled="isGenerating || isSuggestingTitle"
    @blur="saveTitle()"
  />
</div>
```

- [ ] **Step 4: Add title section styles to RecapSummaryStep.vue**

Add to the `<style scoped>` block in `components/RecapSummaryStep.vue`:

```css
.title-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.title-badge {
  background: rgba(208, 152, 92, 0.1);
  color: var(--accent);
}

.title-input {
  width: 100%;
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  color: var(--text-primary);
  font-size: 13px;
  font-family: var(--font-display);
  padding: 8px 12px;
  outline: none;
  transition: border-color var(--transition-fast);
}
.title-input:focus { border-color: var(--accent); }
.title-input:disabled { opacity: 0.6; cursor: not-allowed; }
.title-input::placeholder { color: var(--text-muted); font-style: italic; }
```

- [ ] **Step 5: Create POST /api/sessions/[id]/recap/suggest-title**

Create `server/api/sessions/[id]/recap/suggest-title.post.ts`:

```ts
import type { Database } from '~/server/utils/db'
import { runOneShot, extractJson } from '~/server/utils/aiGenerate'
import { formatTimelineForAi } from '~/server/utils/recapUtils'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))

  const session = db.getSession(id)
  if (!session) {
    throw createError({ statusCode: 404, statusMessage: `Session not found: ${id}` })
  }

  const recap = db.getSessionRecap(id)
  const timelineEvents = db.getTimelineEvents(id)
  const formattedTimeline = formatTimelineForAi(timelineEvents)

  const context = [
    recap?.playerRecap ? `Player recap:\n${recap.playerRecap}` : null,
    formattedTimeline ? `Timeline:\n${formattedTimeline}` : null,
  ].filter(Boolean).join('\n\n')

  const prompt = `You are helping a tabletop RPG game master name a session.

Here is what happened this session:
${context || 'No content yet.'}

Suggest a short, evocative session title (3-6 words). Think of it like a chapter title in a novel — capture the defining moment or theme of the session. No punctuation at the end.

Respond with ONLY a JSON object: {"title":"..."}`

  const raw = await runOneShot(prompt)
  const parsed = extractJson(raw) as { title: string }

  if (typeof parsed.title !== 'string') {
    throw createError({ statusCode: 500, statusMessage: 'AI returned unexpected format' })
  }

  return { title: parsed.title }
})
```

- [ ] **Step 6: Start dev server and verify recap title field**

```bash
npm run dev
```

Navigate to a session in `recap` phase, open the Summary step. Check:
- A "Session Title" input appears above the Generate button
- Typing and blurring saves via `PUT /api/sessions/{id}`
- "Suggest" button calls the AI and populates the field
- After finishing the session, check the vault file — its slug should be `session-{N}-{title-slug}.md` if a title was set

- [ ] **Step 7: Run tests**

```bash
npx vitest run
```

Expected: all tests pass.

- [ ] **Step 8: Commit**

```bash
git add composables/useRecapSummary.ts \
        components/RecapSummaryStep.vue \
        "server/api/sessions/[id]/recap/suggest-title.post.ts"
git commit -m "feat: add session title field and AI suggestion to recap summary"
```
