# Prep Phase Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the session preparation view where the DM pulls vault scenes into a session as target or backup, reviews open threads, and sees an auto-aggregated entity reference panel.

**Architecture:** Thin session layer. Scenes live in the vault (source of truth). The DB stores pointers only: session-scene join, campaign-level threads, thread-scene links. Scene content is read fresh from the vault on every load. The prep page is a scene-first layout with a thread sidebar and entity reference below.

**Tech Stack:** Nuxt 3, Vue 3 (script setup), better-sqlite3, gray-matter, Vitest

**Spec:** `docs/superpowers/specs/2026-06-17-prep-phase-design.md`

---

## File Map

| File | Action | Responsibility |
|------|--------|---------------|
| `server/utils/db.ts` | Modify | Replace situations/threads/scene_meta tables with session_scenes, threads (campaign-scoped), thread_scenes. Add new interfaces and DB methods. |
| `test/unit/server/db.spec.ts` | Modify | Replace situation/thread tests with session_scenes, threads, thread_scenes tests. |
| `server/api/threads/index.get.ts` | Create | List campaign-level threads with status filter |
| `server/api/threads/index.post.ts` | Create | Create a campaign-level thread |
| `server/api/threads/[id].put.ts` | Create | Update a thread |
| `server/api/threads/[id].delete.ts` | Create | Delete a thread |
| `server/api/threads/[id]/scenes.get.ts` | Create | List scene slugs linked to a thread |
| `server/api/threads/[id]/scenes.put.ts` | Create | Set linked scenes for a thread (replace all) |
| `server/api/threads/by-scene/[slug].get.ts` | Create | Reverse lookup: threads linked to a scene |
| `server/api/sessions/[id]/scenes.get.ts` | Create | List scenes pulled into a session |
| `server/api/sessions/[id]/scenes.post.ts` | Create | Pull a scene into a session |
| `server/api/sessions/[id]/scenes/[slug].put.ts` | Create | Update role/annotation/sort_order |
| `server/api/sessions/[id]/scenes/[slug].delete.ts` | Create | Remove a scene from a session |
| `server/api/sessions/[id]/suggestions.get.ts` | Create | Smart suggestions (thread-linked + carryover) |
| `server/api/sessions/[id]/situations.get.ts` | Delete | Replaced by session scenes |
| `server/api/sessions/[id]/situations.post.ts` | Delete | Replaced by session scenes |
| `server/api/sessions/[id]/situations/[situationId].put.ts` | Delete | Replaced by session scenes |
| `server/api/sessions/[id]/situations/[situationId].delete.ts` | Delete | Replaced by session scenes |
| `server/api/sessions/[id]/threads.get.ts` | Delete | Replaced by campaign-level threads |
| `server/api/sessions/[id]/threads.post.ts` | Delete | Replaced by campaign-level threads |
| `server/api/sessions/[id]/threads/[threadId].put.ts` | Delete | Replaced by campaign-level threads |
| `components/SceneCard.vue` | Create | Scene card for prep view (name, type, entities, threads, annotation) |
| `components/ThreadSidebar.vue` | Create | Right sidebar with thread list and coverage indicators |
| `components/ThreadCard.vue` | Create | Individual thread in sidebar |
| `components/SessionEntities.vue` | Create | Entity reference panel grouped by type |
| `components/SceneBrowser.vue` | Create | Modal for browsing/searching/pulling scenes |
| `components/SuggestionsBar.vue` | Create | Compact bar with suggestion counts |
| `pages/sessions/[id]/prep.vue` | Rewrite | Full prep phase layout |

---

### Task 1: DB Schema -- Campaign-Level Threads

Replace the per-session `threads` table with campaign-scoped threads. Add `session_scenes` and `thread_scenes` tables. Remove `situations` and `scene_meta` tables.

**Files:**
- Modify: `server/utils/db.ts`
- Modify: `test/unit/server/db.spec.ts`

- [ ] **Step 1: Write failing tests for campaign-level threads**

Add to `test/unit/server/db.spec.ts`, replacing the existing `threads table` describe block:

```typescript
describe('threads table (campaign-level)', () => {
  it('creates a thread without a session', () => {
    const thread = db.createThread({ description: 'Find the sword', priority: 'urgent' })
    expect(thread.id).toBeDefined()
    expect(thread.description).toBe('Find the sword')
    expect(thread.priority).toBe('urgent')
    expect(thread.status).toBe('open')
  })

  it('creates a thread with source session', () => {
    const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'prep' })
    const thread = db.createThread({ description: 'Kira poisoned', sourceSessionId: session.id })
    expect(thread.sourceSessionId).toBe(session.id)
  })

  it('lists open threads', () => {
    db.createThread({ description: 'Thread A' })
    db.createThread({ description: 'Thread B' })
    const threads = db.listThreads()
    expect(threads).toHaveLength(2)
  })

  it('filters threads by status', () => {
    db.createThread({ description: 'Open thread' })
    const resolved = db.createThread({ description: 'Resolved thread' })
    db.updateThread(resolved.id, { status: 'resolved', resolvedAt: new Date().toISOString() })
    expect(db.listThreads('open')).toHaveLength(1)
    expect(db.listThreads('resolved')).toHaveLength(1)
  })

  it('updates a thread', () => {
    const thread = db.createThread({ description: 'Find sword' })
    db.updateThread(thread.id, { priority: 'background' })
    const updated = db.getThread(thread.id)
    expect(updated!.priority).toBe('background')
  })

  it('deletes a thread', () => {
    const thread = db.createThread({ description: 'Temp thread' })
    db.deleteThread(thread.id)
    expect(db.listThreads()).toHaveLength(0)
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run test/unit/server/db.spec.ts`
Expected: FAIL -- `db.createThread` is not a function

- [ ] **Step 3: Update interfaces and table creation in db.ts**

Replace the `Thread` interface and add new interfaces at the top of `server/utils/db.ts`:

```typescript
export interface Thread {
  id: number
  description: string
  priority: string
  status: string
  createdAt: string
  resolvedAt: string | null
  sourceSessionId: number | null
}

export interface SessionScene {
  id: number
  sessionId: number
  sceneSlug: string
  role: string
  annotation: string | null
  sortOrder: number
}

export interface ThreadScene {
  threadId: number
  sceneSlug: string
}
```

Replace the `situations`, `threads`, and `scene_meta` CREATE TABLE statements in `createDatabase` with:

```sql
CREATE TABLE IF NOT EXISTS threads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  description TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'active',
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  resolved_at TEXT,
  source_session_id INTEGER
);

CREATE TABLE IF NOT EXISTS session_scenes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  scene_slug TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'target',
  annotation TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  UNIQUE(session_id, scene_slug)
);

CREATE TABLE IF NOT EXISTS thread_scenes (
  thread_id INTEGER NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
  scene_slug TEXT NOT NULL,
  PRIMARY KEY (thread_id, scene_slug)
);
```

Remove the `Situation` and `SceneMeta` interfaces. Remove `mapSituation`, `mapSceneMeta` functions and all situation/sceneMeta methods from the `db` object.

Add `mapThread` (updated, no sessionId), `mapSessionScene`, and new methods:

```typescript
function mapThread(row: Record<string, unknown>): Thread {
  return {
    id: row.id as number,
    description: row.description as string,
    priority: row.priority as string,
    status: row.status as string,
    createdAt: row.created_at as string,
    resolvedAt: (row.resolved_at as string) || null,
    sourceSessionId: (row.source_session_id as number) || null,
  }
}

function mapSessionScene(row: Record<string, unknown>): SessionScene {
  return {
    id: row.id as number,
    sessionId: row.session_id as number,
    sceneSlug: row.scene_slug as string,
    role: row.role as string,
    annotation: (row.annotation as string) || null,
    sortOrder: row.sort_order as number,
  }
}
```

Update the `Database` interface -- remove all situation/sceneMeta/old-thread methods, add:

```typescript
createThread(input: { description: string; priority?: string; sourceSessionId?: number }): Thread
getThread(id: number): Thread | undefined
listThreads(status?: string): Thread[]
updateThread(id: number, updates: Record<string, unknown>): void
deleteThread(id: number): void

addSessionScene(sessionId: number, input: { sceneSlug: string; role?: string; annotation?: string }): SessionScene
getSessionScenes(sessionId: number): SessionScene[]
updateSessionScene(sessionId: number, sceneSlug: string, updates: Record<string, unknown>): void
removeSessionScene(sessionId: number, sceneSlug: string): void

linkThreadScene(threadId: number, sceneSlug: string): void
unlinkThreadScene(threadId: number, sceneSlug: string): void
getThreadScenes(threadId: number): string[]
getSceneThreads(sceneSlug: string): Thread[]
setThreadScenes(threadId: number, sceneSlugs: string[]): void
```

Add implementations:

```typescript
createThread({ description, priority, sourceSessionId }) {
  const stmt = sqlite.prepare('INSERT INTO threads (description, priority, source_session_id) VALUES (?, ?, ?)')
  const result = stmt.run(description, priority ?? 'active', sourceSessionId ?? null)
  return mapThread(sqlite.prepare('SELECT * FROM threads WHERE id = ?').get(result.lastInsertRowid) as Record<string, unknown>)
},

getThread(id) {
  const row = sqlite.prepare('SELECT * FROM threads WHERE id = ?').get(id) as Record<string, unknown> | undefined
  return row ? mapThread(row) : undefined
},

listThreads(status?) {
  if (status) {
    const rows = sqlite.prepare('SELECT * FROM threads WHERE status = ? ORDER BY created_at ASC').all(status) as Record<string, unknown>[]
    return rows.map(mapThread)
  }
  const rows = sqlite.prepare('SELECT * FROM threads ORDER BY created_at ASC').all() as Record<string, unknown>[]
  return rows.map(mapThread)
},

updateThread(id, updates) {
  const sets: string[] = []
  const values: unknown[] = []
  for (const [key, val] of Object.entries(updates)) {
    const col = key.replace(/([A-Z])/g, '_$1').toLowerCase()
    sets.push(`${col} = ?`)
    values.push(val)
  }
  if (sets.length === 0) return
  values.push(id)
  sqlite.prepare(`UPDATE threads SET ${sets.join(', ')} WHERE id = ?`).run(...values)
},

deleteThread(id) {
  sqlite.prepare('DELETE FROM threads WHERE id = ?').run(id)
},

addSessionScene(sessionId, { sceneSlug, role, annotation }) {
  const stmt = sqlite.prepare('INSERT INTO session_scenes (session_id, scene_slug, role, annotation) VALUES (?, ?, ?, ?)')
  const result = stmt.run(sessionId, sceneSlug, role ?? 'target', annotation ?? null)
  return mapSessionScene(sqlite.prepare('SELECT * FROM session_scenes WHERE id = ?').get(result.lastInsertRowid) as Record<string, unknown>)
},

getSessionScenes(sessionId) {
  const rows = sqlite.prepare('SELECT * FROM session_scenes WHERE session_id = ? ORDER BY sort_order ASC, id ASC').all(sessionId) as Record<string, unknown>[]
  return rows.map(mapSessionScene)
},

updateSessionScene(sessionId, sceneSlug, updates) {
  const sets: string[] = []
  const values: unknown[] = []
  for (const [key, val] of Object.entries(updates)) {
    const col = key.replace(/([A-Z])/g, '_$1').toLowerCase()
    sets.push(`${col} = ?`)
    values.push(val)
  }
  if (sets.length === 0) return
  values.push(sessionId, sceneSlug)
  sqlite.prepare(`UPDATE session_scenes SET ${sets.join(', ')} WHERE session_id = ? AND scene_slug = ?`).run(...values)
},

removeSessionScene(sessionId, sceneSlug) {
  sqlite.prepare('DELETE FROM session_scenes WHERE session_id = ? AND scene_slug = ?').run(sessionId, sceneSlug)
},

linkThreadScene(threadId, sceneSlug) {
  sqlite.prepare('INSERT OR IGNORE INTO thread_scenes (thread_id, scene_slug) VALUES (?, ?)').run(threadId, sceneSlug)
},

unlinkThreadScene(threadId, sceneSlug) {
  sqlite.prepare('DELETE FROM thread_scenes WHERE thread_id = ? AND scene_slug = ?').run(threadId, sceneSlug)
},

getThreadScenes(threadId) {
  const rows = sqlite.prepare('SELECT scene_slug FROM thread_scenes WHERE thread_id = ?').all(threadId) as Record<string, unknown>[]
  return rows.map(r => r.scene_slug as string)
},

getSceneThreads(sceneSlug) {
  const rows = sqlite.prepare('SELECT t.* FROM threads t JOIN thread_scenes ts ON t.id = ts.thread_id WHERE ts.scene_slug = ?').all(sceneSlug) as Record<string, unknown>[]
  return rows.map(mapThread)
},

setThreadScenes(threadId, sceneSlugs) {
  sqlite.prepare('DELETE FROM thread_scenes WHERE thread_id = ?').run(threadId)
  const stmt = sqlite.prepare('INSERT INTO thread_scenes (thread_id, scene_slug) VALUES (?, ?)')
  for (const slug of sceneSlugs) {
    stmt.run(threadId, slug)
  }
},
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run test/unit/server/db.spec.ts`
Expected: PASS for new thread tests; old situation/thread tests should be removed.

- [ ] **Step 5: Commit**

```bash
git add server/utils/db.ts test/unit/server/db.spec.ts
git commit -m "feat: replace situations/scene_meta with campaign-level threads and session_scenes"
```

---

### Task 2: DB Tests -- Session Scenes and Thread-Scene Links

**Files:**
- Modify: `test/unit/server/db.spec.ts`

- [ ] **Step 1: Write failing tests for session_scenes**

Add to `test/unit/server/db.spec.ts`:

```typescript
describe('session_scenes table', () => {
  it('adds a scene to a session', () => {
    const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'prep' })
    const ss = db.addSessionScene(session.id, { sceneSlug: 'healers-bargain' })
    expect(ss.sceneSlug).toBe('healers-bargain')
    expect(ss.role).toBe('target')
    expect(ss.annotation).toBeNull()
  })

  it('adds a backup scene', () => {
    const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'prep' })
    const ss = db.addSessionScene(session.id, { sceneSlug: 'goblin-ambush', role: 'backup' })
    expect(ss.role).toBe('backup')
  })

  it('prevents duplicate scene in same session', () => {
    const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'prep' })
    db.addSessionScene(session.id, { sceneSlug: 'healers-bargain' })
    expect(() => db.addSessionScene(session.id, { sceneSlug: 'healers-bargain' })).toThrow()
  })

  it('lists session scenes ordered by sort_order', () => {
    const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'prep' })
    db.addSessionScene(session.id, { sceneSlug: 'scene-b' })
    db.addSessionScene(session.id, { sceneSlug: 'scene-a' })
    db.updateSessionScene(session.id, 'scene-a', { sortOrder: 0 })
    db.updateSessionScene(session.id, 'scene-b', { sortOrder: 1 })
    const scenes = db.getSessionScenes(session.id)
    expect(scenes[0].sceneSlug).toBe('scene-a')
    expect(scenes[1].sceneSlug).toBe('scene-b')
  })

  it('updates role and annotation', () => {
    const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'prep' })
    db.addSessionScene(session.id, { sceneSlug: 'healers-bargain' })
    db.updateSessionScene(session.id, 'healers-bargain', { role: 'backup', annotation: 'Use if time permits' })
    const scenes = db.getSessionScenes(session.id)
    expect(scenes[0].role).toBe('backup')
    expect(scenes[0].annotation).toBe('Use if time permits')
  })

  it('removes a scene from session', () => {
    const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'prep' })
    db.addSessionScene(session.id, { sceneSlug: 'healers-bargain' })
    db.removeSessionScene(session.id, 'healers-bargain')
    expect(db.getSessionScenes(session.id)).toHaveLength(0)
  })

  it('allows same scene in different sessions', () => {
    const s1 = db.createSession({ vaultSessionSlug: 'session-001', phase: 'prep' })
    const s2 = db.createSession({ vaultSessionSlug: 'session-002', phase: 'prep' })
    db.addSessionScene(s1.id, { sceneSlug: 'healers-bargain' })
    db.addSessionScene(s2.id, { sceneSlug: 'healers-bargain' })
    expect(db.getSessionScenes(s1.id)).toHaveLength(1)
    expect(db.getSessionScenes(s2.id)).toHaveLength(1)
  })
})
```

- [ ] **Step 2: Run tests to verify they pass**

Run: `npx vitest run test/unit/server/db.spec.ts`
Expected: PASS (implementation already done in Task 1)

- [ ] **Step 3: Write tests for thread_scenes**

```typescript
describe('thread_scenes table', () => {
  it('links a thread to a scene', () => {
    const thread = db.createThread({ description: 'Kira poison' })
    db.linkThreadScene(thread.id, 'healers-bargain')
    const scenes = db.getThreadScenes(thread.id)
    expect(scenes).toEqual(['healers-bargain'])
  })

  it('links a thread to multiple scenes', () => {
    const thread = db.createThread({ description: 'Iron Guild' })
    db.linkThreadScene(thread.id, 'healers-bargain')
    db.linkThreadScene(thread.id, 'gloomfen-dangers')
    expect(db.getThreadScenes(thread.id)).toHaveLength(2)
  })

  it('gets threads for a scene (reverse lookup)', () => {
    const t1 = db.createThread({ description: 'Thread A' })
    const t2 = db.createThread({ description: 'Thread B' })
    db.linkThreadScene(t1.id, 'healers-bargain')
    db.linkThreadScene(t2.id, 'healers-bargain')
    const threads = db.getSceneThreads('healers-bargain')
    expect(threads).toHaveLength(2)
  })

  it('replaces all scene links for a thread', () => {
    const thread = db.createThread({ description: 'Thread A' })
    db.linkThreadScene(thread.id, 'scene-a')
    db.linkThreadScene(thread.id, 'scene-b')
    db.setThreadScenes(thread.id, ['scene-c'])
    expect(db.getThreadScenes(thread.id)).toEqual(['scene-c'])
  })

  it('unlinks a thread from a scene', () => {
    const thread = db.createThread({ description: 'Thread A' })
    db.linkThreadScene(thread.id, 'scene-a')
    db.unlinkThreadScene(thread.id, 'scene-a')
    expect(db.getThreadScenes(thread.id)).toHaveLength(0)
  })

  it('cascades delete when thread is deleted', () => {
    const thread = db.createThread({ description: 'Temp' })
    db.linkThreadScene(thread.id, 'scene-a')
    db.deleteThread(thread.id)
    expect(db.getSceneThreads('scene-a')).toHaveLength(0)
  })

  it('ignores duplicate links', () => {
    const thread = db.createThread({ description: 'Thread A' })
    db.linkThreadScene(thread.id, 'scene-a')
    db.linkThreadScene(thread.id, 'scene-a')
    expect(db.getThreadScenes(thread.id)).toHaveLength(1)
  })
})
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run test/unit/server/db.spec.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add test/unit/server/db.spec.ts
git commit -m "test: add session_scenes and thread_scenes tests"
```

---

### Task 3: Thread API Routes (campaign-level)

**Files:**
- Create: `server/api/threads/index.get.ts`
- Create: `server/api/threads/index.post.ts`
- Create: `server/api/threads/[id].put.ts`
- Create: `server/api/threads/[id].delete.ts`
- Delete: `server/api/sessions/[id]/threads.get.ts`
- Delete: `server/api/sessions/[id]/threads.post.ts`
- Delete: `server/api/sessions/[id]/threads/[threadId].put.ts`

- [ ] **Step 1: Create GET /api/threads**

Create `server/api/threads/index.get.ts`:

```typescript
import type { Database } from '~/server/utils/db'

export default defineEventHandler((event) => {
  const db = event.context.db as Database
  const query = getQuery(event)
  const status = query.status as string | undefined
  return db.listThreads(status)
})
```

- [ ] **Step 2: Create POST /api/threads**

Create `server/api/threads/index.post.ts`:

```typescript
import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const body = await readBody(event)
  const { description, priority, sourceSessionId } = body

  if (!description) {
    throw createError({ statusCode: 400, statusMessage: 'Missing required field: description' })
  }

  return db.createThread({ description, priority, sourceSessionId })
})
```

- [ ] **Step 3: Create PUT /api/threads/:id**

Create `server/api/threads/[id].put.ts`:

```typescript
import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))
  const body = await readBody(event)

  const thread = db.getThread(id)
  if (!thread) {
    throw createError({ statusCode: 404, statusMessage: `Thread not found: ${id}` })
  }

  db.updateThread(id, body)
  return db.getThread(id)
})
```

- [ ] **Step 4: Create DELETE /api/threads/:id**

Create `server/api/threads/[id].delete.ts`:

```typescript
import type { Database } from '~/server/utils/db'

export default defineEventHandler((event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))

  const thread = db.getThread(id)
  if (!thread) {
    throw createError({ statusCode: 404, statusMessage: `Thread not found: ${id}` })
  }

  db.deleteThread(id)
  return { success: true }
})
```

- [ ] **Step 5: Delete old session-scoped thread routes**

Delete these files:
- `server/api/sessions/[id]/threads.get.ts`
- `server/api/sessions/[id]/threads.post.ts`
- `server/api/sessions/[id]/threads/[threadId].put.ts`

- [ ] **Step 6: Commit**

```bash
git add server/api/threads/
git rm server/api/sessions/\[id\]/threads.get.ts server/api/sessions/\[id\]/threads.post.ts server/api/sessions/\[id\]/threads/\[threadId\].put.ts
git commit -m "feat: add campaign-level thread API routes, remove session-scoped routes"
```

---

### Task 4: Thread-Scene Link API Routes

**Files:**
- Create: `server/api/threads/[id]/scenes.get.ts`
- Create: `server/api/threads/[id]/scenes.put.ts`
- Create: `server/api/threads/by-scene/[slug].get.ts`

- [ ] **Step 1: Create GET /api/threads/:id/scenes**

Create `server/api/threads/[id]/scenes.get.ts`:

```typescript
import type { Database } from '~/server/utils/db'

export default defineEventHandler((event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))

  const thread = db.getThread(id)
  if (!thread) {
    throw createError({ statusCode: 404, statusMessage: `Thread not found: ${id}` })
  }

  return db.getThreadScenes(id)
})
```

- [ ] **Step 2: Create PUT /api/threads/:id/scenes**

Create `server/api/threads/[id]/scenes.put.ts`:

```typescript
import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))
  const body = await readBody(event)

  const thread = db.getThread(id)
  if (!thread) {
    throw createError({ statusCode: 404, statusMessage: `Thread not found: ${id}` })
  }

  const { sceneSlugs } = body
  if (!Array.isArray(sceneSlugs)) {
    throw createError({ statusCode: 400, statusMessage: 'sceneSlugs must be an array' })
  }

  db.setThreadScenes(id, sceneSlugs)
  return db.getThreadScenes(id)
})
```

- [ ] **Step 3: Create GET /api/threads/by-scene/:slug**

Create `server/api/threads/by-scene/[slug].get.ts`:

```typescript
import type { Database } from '~/server/utils/db'

export default defineEventHandler((event) => {
  const db = event.context.db as Database
  const slug = getRouterParam(event, 'slug')!
  return db.getSceneThreads(slug)
})
```

- [ ] **Step 4: Commit**

```bash
git add server/api/threads/
git commit -m "feat: add thread-scene link API routes"
```

---

### Task 5: Session Scenes API Routes

**Files:**
- Create: `server/api/sessions/[id]/scenes.get.ts`
- Create: `server/api/sessions/[id]/scenes.post.ts`
- Create: `server/api/sessions/[id]/scenes/[slug].put.ts`
- Create: `server/api/sessions/[id]/scenes/[slug].delete.ts`
- Delete: `server/api/sessions/[id]/situations.get.ts`
- Delete: `server/api/sessions/[id]/situations.post.ts`
- Delete: `server/api/sessions/[id]/situations/[situationId].put.ts`
- Delete: `server/api/sessions/[id]/situations/[situationId].delete.ts`

- [ ] **Step 1: Create GET /api/sessions/:id/scenes**

Create `server/api/sessions/[id]/scenes.get.ts`:

```typescript
import type { Database } from '~/server/utils/db'

export default defineEventHandler((event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))
  return db.getSessionScenes(id)
})
```

- [ ] **Step 2: Create POST /api/sessions/:id/scenes**

Create `server/api/sessions/[id]/scenes.post.ts`:

```typescript
import type { Database } from '~/server/utils/db'
import type { VaultService } from '~/server/utils/vault'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const vault = event.context.vault as VaultService
  const sessionId = Number(getRouterParam(event, 'id'))
  const body = await readBody(event)
  const { sceneSlug, role, annotation } = body

  if (!sceneSlug) {
    throw createError({ statusCode: 400, statusMessage: 'Missing required field: sceneSlug' })
  }

  const session = db.getSession(sessionId)
  if (!session) {
    throw createError({ statusCode: 404, statusMessage: `Session not found: ${sessionId}` })
  }

  const scene = await vault.readEntity('scene', sceneSlug)
  await vault.writeEntity('scene', sceneSlug, { ...scene.data, status: 'active' }, scene.body)

  return db.addSessionScene(sessionId, { sceneSlug, role, annotation })
})
```

- [ ] **Step 3: Create PUT /api/sessions/:id/scenes/:slug**

Create `server/api/sessions/[id]/scenes/[slug].put.ts`:

```typescript
import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const sessionId = Number(getRouterParam(event, 'id'))
  const sceneSlug = getRouterParam(event, 'slug')!
  const body = await readBody(event)

  db.updateSessionScene(sessionId, sceneSlug, body)
  const scenes = db.getSessionScenes(sessionId)
  return scenes.find(s => s.sceneSlug === sceneSlug)
})
```

- [ ] **Step 4: Create DELETE /api/sessions/:id/scenes/:slug**

Create `server/api/sessions/[id]/scenes/[slug].delete.ts`:

```typescript
import type { Database } from '~/server/utils/db'
import type { VaultService } from '~/server/utils/vault'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const vault = event.context.vault as VaultService
  const sessionId = Number(getRouterParam(event, 'id'))
  const sceneSlug = getRouterParam(event, 'slug')!

  try {
    const scene = await vault.readEntity('scene', sceneSlug)
    if (scene.data.status === 'active') {
      await vault.writeEntity('scene', sceneSlug, { ...scene.data, status: 'prepared' }, scene.body)
    }
  } catch {
    // Scene may have been deleted from vault -- still remove from session
  }

  db.removeSessionScene(sessionId, sceneSlug)
  return { success: true }
})
```

- [ ] **Step 5: Delete old situation routes**

Delete these files:
- `server/api/sessions/[id]/situations.get.ts`
- `server/api/sessions/[id]/situations.post.ts`
- `server/api/sessions/[id]/situations/[situationId].put.ts`
- `server/api/sessions/[id]/situations/[situationId].delete.ts`

- [ ] **Step 6: Commit**

```bash
git add server/api/sessions/
git rm server/api/sessions/\[id\]/situations.get.ts server/api/sessions/\[id\]/situations.post.ts server/api/sessions/\[id\]/situations/\[situationId\].put.ts server/api/sessions/\[id\]/situations/\[situationId\].delete.ts
git commit -m "feat: add session scenes API, remove old situation routes"
```

---

### Task 6: Suggestions API Route

**Files:**
- Create: `server/api/sessions/[id]/suggestions.get.ts`

- [ ] **Step 1: Create GET /api/sessions/:id/suggestions**

Create `server/api/sessions/[id]/suggestions.get.ts`:

```typescript
import type { Database } from '~/server/utils/db'
import type { VaultService } from '~/server/utils/vault'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const vault = event.context.vault as VaultService
  const sessionId = Number(getRouterParam(event, 'id'))

  const currentScenes = db.getSessionScenes(sessionId)
  const currentSlugs = new Set(currentScenes.map(s => s.sceneSlug))

  // Thread-suggested: scenes linked to open threads, not already in this session
  const openThreads = db.listThreads('open')
  const fromThreads: Array<{ thread: { id: number; description: string }; scenes: string[] }> = []

  for (const thread of openThreads) {
    const linkedSlugs = db.getThreadScenes(thread.id)
    const available: string[] = []
    for (const slug of linkedSlugs) {
      if (currentSlugs.has(slug)) continue
      try {
        const scene = await vault.readEntity('scene', slug)
        if (scene.data.status === 'prepared' || scene.data.status === 'skipped') {
          available.push(slug)
        }
      } catch {
        // Scene deleted from vault
      }
    }
    if (available.length > 0) {
      fromThreads.push({ thread: { id: thread.id, description: thread.description }, scenes: available })
    }
  }

  // Carryover: scenes from previous session with status=skipped
  const allSessions = db.listSessions()
  const currentIdx = allSessions.findIndex(s => s.id === sessionId)
  const fromPrevious: string[] = []

  if (currentIdx >= 0 && currentIdx < allSessions.length - 1) {
    const prevSession = allSessions[currentIdx + 1] // listSessions is DESC order
    const prevScenes = db.getSessionScenes(prevSession.id)
    for (const ps of prevScenes) {
      if (currentSlugs.has(ps.sceneSlug)) continue
      try {
        const scene = await vault.readEntity('scene', ps.sceneSlug)
        if (scene.data.status === 'skipped') {
          fromPrevious.push(ps.sceneSlug)
        }
      } catch {
        // Scene deleted
      }
    }
  }

  return { fromThreads, fromPrevious }
})
```

- [ ] **Step 2: Commit**

```bash
git add server/api/sessions/\[id\]/suggestions.get.ts
git commit -m "feat: add session suggestions API (thread-linked + carryover)"
```

---

### Task 7: SceneCard Component

**Files:**
- Create: `components/SceneCard.vue`

- [ ] **Step 1: Create SceneCard.vue**

Create `components/SceneCard.vue`:

```vue
<script setup lang="ts">
const props = defineProps<{
  scene: {
    data: Record<string, unknown>
    body: string
    slug: string
  }
  role: 'target' | 'backup'
  annotation?: string | null
  threads?: Array<{ id: number; description: string }>
}>()

const emit = defineEmits<{
  click: []
  'update:role': [role: string]
  'update:annotation': [annotation: string]
  remove: []
}>()

const slideOver = useSlideOver()

const sceneType = computed(() => (props.scene.data.sceneType as string) || 'roleplay')
const hook = computed(() => (props.scene.data.hook as string) || '')
const linkedEntities = computed(() => {
  const raw = props.scene.data.linkedEntities
  if (!raw || !Array.isArray(raw)) return []
  return (raw as string[]).map(link => {
    const match = link.match(/\[\[(.+?)\]\]/)
    return match ? match[1] : link
  })
})

const typeColors: Record<string, { color: string; bg: string }> = {
  roleplay: { color: '#2ab5a0', bg: '#1a2a28' },
  combat: { color: '#e05555', bg: '#2a1818' },
  exploration: { color: '#e0a030', bg: '#2a2518' },
  social: { color: '#2ab5a0', bg: '#1a2a28' },
  puzzle: { color: '#a07cd4', bg: '#1f1a2a' },
  travel: { color: '#6a9fd8', bg: '#1a1a2a' },
}

const typeStyle = computed(() => typeColors[sceneType.value] || typeColors.roleplay)

const editingAnnotation = ref(false)
const annotationText = ref(props.annotation || '')

function saveAnnotation() {
  editingAnnotation.value = false
  emit('update:annotation', annotationText.value)
}

function openScene() {
  slideOver.open('scene', props.scene.slug)
}

const showMenu = ref(false)
</script>

<template>
  <div
    class="scene-card"
    :class="{ backup: role === 'backup' }"
    :style="{ borderLeftColor: role === 'target' ? typeStyle.color : 'var(--border)' }"
    @click="openScene"
  >
    <div class="card-header">
      <span class="card-name">{{ scene.data.name }}</span>
      <div class="card-actions">
        <span class="type-badge" :style="{ color: typeStyle.color, background: typeStyle.bg }">
          {{ sceneType }}
        </span>
        <div class="menu-wrap" @click.stop>
          <button class="menu-btn" @click="showMenu = !showMenu">&#8942;</button>
          <div v-if="showMenu" class="menu-dropdown">
            <button v-if="role === 'target'" @click="emit('update:role', 'backup'); showMenu = false">
              Move to backup
            </button>
            <button v-else @click="emit('update:role', 'target'); showMenu = false">
              Move to target
            </button>
            <button @click="editingAnnotation = true; showMenu = false">Edit annotation</button>
            <button class="danger" @click="emit('remove'); showMenu = false">Remove from session</button>
          </div>
        </div>
      </div>
    </div>

    <p class="card-desc">{{ scene.data.hook || scene.body?.substring(0, 120) }}</p>

    <div v-if="linkedEntities.length" class="entity-chips">
      <span v-for="slug in linkedEntities" :key="slug" class="entity-chip">
        {{ slug }}
      </span>
    </div>

    <div v-if="threads?.length" class="thread-badges">
      <span v-for="t in threads" :key="t.id" class="thread-badge">
        &#8623; {{ t.description }}
      </span>
    </div>

    <div v-if="hook" class="trigger-hint">&#8618; {{ hook }}</div>

    <div v-if="annotation || editingAnnotation" class="annotation" @click.stop>
      <template v-if="editingAnnotation">
        <input
          v-model="annotationText"
          class="annotation-input"
          placeholder="Session note..."
          @keydown.enter="saveAnnotation"
          @blur="saveAnnotation"
        />
      </template>
      <template v-else>
        <span class="annotation-text">&#9998; {{ annotation }}</span>
      </template>
    </div>
  </div>
</template>

<style scoped>
.scene-card {
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-left: 3px solid var(--accent);
  border-radius: var(--radius-lg);
  padding: 14px 16px;
  cursor: pointer;
  transition: border-color var(--transition-fast);
  min-width: 260px;
  max-width: 380px;
  flex: 1;
}
.scene-card:hover { border-color: var(--text-muted); }
.scene-card.backup { opacity: 0.75; }
.card-header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 8px; }
.card-name { color: var(--text-primary); font-size: 14px; font-weight: 600; }
.card-actions { display: flex; gap: 6px; align-items: center; }
.type-badge { font-size: 10px; padding: 2px 8px; border-radius: 10px; }
.menu-wrap { position: relative; }
.menu-btn { background: none; border: none; color: var(--text-muted); font-size: 14px; cursor: pointer; padding: 0 4px; }
.menu-dropdown {
  position: absolute; right: 0; top: 100%; background: var(--bg-secondary);
  border: 1px solid var(--border); border-radius: var(--radius-md);
  padding: 4px 0; z-index: 10; min-width: 160px;
}
.menu-dropdown button {
  display: block; width: 100%; text-align: left; padding: 6px 12px;
  background: none; border: none; color: var(--text-secondary); font-size: 12px; cursor: pointer;
}
.menu-dropdown button:hover { background: var(--bg-tertiary); }
.menu-dropdown button.danger { color: #e05555; }
.card-desc { color: var(--text-muted); font-size: 12px; line-height: 1.6; margin-bottom: 10px; }
.entity-chips { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 8px; }
.entity-chip { color: var(--accent); font-size: 10px; background: var(--accent-bg); padding: 1px 7px; border-radius: 8px; }
.thread-badges { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 8px; }
.thread-badge {
  color: #c084cf; font-size: 10px; background: #1f1a2a;
  padding: 1px 7px; border-radius: 8px; border: 1px solid #2a2040;
}
.trigger-hint { color: var(--text-muted); font-size: 11px; font-style: italic; }
.annotation {
  border-top: 1px solid var(--border); margin-top: 10px; padding-top: 8px;
}
.annotation-text { color: var(--text-muted); font-size: 11px; font-style: italic; }
.annotation-input {
  width: 100%; background: var(--bg-tertiary); border: 1px solid var(--border);
  border-radius: var(--radius-sm); color: var(--text-secondary); font-size: 11px;
  padding: 4px 8px;
}
</style>
```

- [ ] **Step 2: Commit**

```bash
git add components/SceneCard.vue
git commit -m "feat: add SceneCard component for prep view"
```

---

### Task 8: ThreadCard and ThreadSidebar Components

**Files:**
- Create: `components/ThreadCard.vue`
- Create: `components/ThreadSidebar.vue`

- [ ] **Step 1: Create ThreadCard.vue**

Create `components/ThreadCard.vue`:

```vue
<script setup lang="ts">
const props = defineProps<{
  thread: {
    id: number
    description: string
    priority: string
    status: string
  }
  linkedScenes: Array<{ slug: string; name: string; role: 'target' | 'backup' }>
}>()

defineEmits<{
  createScene: [threadId: number]
}>()

const coverageLevel = computed(() => {
  if (props.linkedScenes.length === 0) return 'uncovered'
  if (props.linkedScenes.some(s => s.role === 'target')) return 'target'
  return 'backup'
})

const priorityColors: Record<string, { color: string; bg: string }> = {
  urgent: { color: '#e05555', bg: '#2a1818' },
  active: { color: '#e0a030', bg: '#2a2518' },
  background: { color: 'var(--text-muted)', bg: 'var(--bg-tertiary)' },
}

const priorityStyle = computed(() => priorityColors[props.thread.priority] || priorityColors.active)

const borderColor = computed(() => {
  if (coverageLevel.value === 'target') return 'var(--accent)'
  if (coverageLevel.value === 'backup') return 'var(--text-muted)'
  return '#e0a030'
})
</script>

<template>
  <div class="thread-card" :style="{ borderLeftColor: borderColor }">
    <div class="thread-header">
      <span class="thread-desc">{{ thread.description }}</span>
      <span class="priority-badge" :style="{ color: priorityStyle.color, background: priorityStyle.bg }">
        {{ thread.priority }}
      </span>
    </div>
    <div v-if="linkedScenes.length" class="linked-scenes">
      <div v-for="scene in linkedScenes" :key="scene.slug" class="linked-scene">
        <span :class="['check', coverageLevel]">&#10003;</span>
        <span class="scene-name">{{ scene.name }}</span>
        <span class="role-label">{{ scene.role }}</span>
      </div>
    </div>
    <div v-else class="uncovered">
      <span class="uncovered-icon">&#9675;</span>
      <span class="uncovered-text">No scene prepared</span>
    </div>
    <button
      v-if="linkedScenes.length === 0"
      class="create-scene-btn"
      @click.stop="$emit('createScene', thread.id)"
    >
      + Create scene
    </button>
  </div>
</template>

<style scoped>
.thread-card {
  padding: 10px; background: var(--bg-tertiary); border-radius: 6px;
  border-left: 3px solid var(--accent); margin-bottom: 10px;
}
.thread-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px; }
.thread-desc { color: var(--text-secondary); font-size: 12px; font-weight: 500; }
.priority-badge { font-size: 10px; padding: 1px 6px; border-radius: 8px; }
.linked-scenes { display: flex; flex-direction: column; gap: 3px; margin-top: 6px; }
.linked-scene { display: flex; align-items: center; gap: 4px; }
.check { font-size: 10px; }
.check.target { color: var(--accent); }
.check.backup { color: var(--text-muted); }
.scene-name { font-size: 10px; color: var(--accent); }
.role-label { font-size: 9px; color: var(--text-muted); margin-left: 2px; }
.uncovered { display: flex; align-items: center; gap: 4px; margin-top: 4px; }
.uncovered-icon { color: #e0a030; font-size: 10px; }
.uncovered-text { color: #e0a030; font-size: 10px; }
.create-scene-btn {
  margin-top: 6px; background: none; border: 1px solid var(--accent-border);
  color: var(--accent); font-size: 10px; padding: 1px 6px; border-radius: 4px; cursor: pointer;
}
</style>
```

- [ ] **Step 2: Create ThreadSidebar.vue**

Create `components/ThreadSidebar.vue`:

```vue
<script setup lang="ts">
const props = defineProps<{
  threads: Array<{
    id: number
    description: string
    priority: string
    status: string
  }>
  sessionScenes: Array<{ sceneSlug: string; role: string }>
  threadSceneMap: Record<number, string[]>
  sceneNames: Record<string, string>
}>()

const emit = defineEmits<{
  createThread: []
  createScene: [threadId: number]
}>()

const coveredCount = computed(() =>
  props.threads.filter(t => (props.threadSceneMap[t.id] || []).some(slug =>
    props.sessionScenes.some(ss => ss.sceneSlug === slug)
  )).length
)

const uncoveredCount = computed(() => props.threads.length - coveredCount.value)

function getLinkedScenes(threadId: number) {
  const slugs = props.threadSceneMap[threadId] || []
  return slugs
    .filter(slug => props.sessionScenes.some(ss => ss.sceneSlug === slug))
    .map(slug => {
      const ss = props.sessionScenes.find(ss => ss.sceneSlug === slug)!
      return { slug, name: props.sceneNames[slug] || slug, role: ss.role as 'target' | 'backup' }
    })
}
</script>

<template>
  <aside class="thread-sidebar">
    <div class="sidebar-header">
      <h3>Open Threads</h3>
      <span class="coverage-summary">
        {{ coveredCount }} covered &middot; {{ uncoveredCount }} uncovered
      </span>
    </div>

    <ThreadCard
      v-for="thread in threads"
      :key="thread.id"
      :thread="thread"
      :linked-scenes="getLinkedScenes(thread.id)"
      @create-scene="emit('createScene', $event)"
    />

    <div class="sidebar-divider" />
    <button class="add-thread-btn" @click="emit('createThread')">+ Add thread</button>
  </aside>
</template>

<style scoped>
.thread-sidebar {
  width: 280px; background: var(--bg-secondary); border-left: 1px solid var(--border);
  padding: 16px; flex-shrink: 0; overflow-y: auto;
}
.sidebar-header { margin-bottom: 14px; }
.sidebar-header h3 { color: var(--text-primary); font-size: 14px; font-weight: 600; margin-bottom: 4px; }
.coverage-summary { color: var(--text-muted); font-size: 11px; }
.sidebar-divider { border-top: 1px solid var(--border); margin: 14px 0; }
.add-thread-btn {
  display: block; margin: 0 auto; background: none; border: 1px solid var(--border);
  color: var(--text-muted); font-size: 11px; padding: 3px 10px; border-radius: 4px; cursor: pointer;
}
</style>
```

- [ ] **Step 3: Commit**

```bash
git add components/ThreadCard.vue components/ThreadSidebar.vue
git commit -m "feat: add ThreadCard and ThreadSidebar components"
```

---

### Task 9: SessionEntities and SuggestionsBar Components

**Files:**
- Create: `components/SessionEntities.vue`
- Create: `components/SuggestionsBar.vue`

- [ ] **Step 1: Create SessionEntities.vue**

Create `components/SessionEntities.vue`:

```vue
<script setup lang="ts">
const props = defineProps<{
  scenes: Array<{
    slug: string
    data: Record<string, unknown>
  }>
}>()

const slideOver = useSlideOver()

interface EntityEntry {
  slug: string
  name: string
  detail: string
  sourceScene: string
  entityType: string
}

const entityTypeConfig: Record<string, { icon: string; label: string; color: string }> = {
  npc: { icon: '♙', label: 'NPCs', color: 'var(--entity-npc)' },
  location: { icon: '⛪', label: 'Locations', color: 'var(--entity-location)' },
  item: { icon: '✳', label: 'Items', color: 'var(--entity-item)' },
  faction: { icon: '⚔', label: 'Factions', color: 'var(--entity-faction)' },
  lore: { icon: '✎', label: 'Lore', color: 'var(--entity-lore)' },
}

const api = useApi()

const { data: resolvedEntities } = await useAsyncData(
  'session-entities',
  async () => {
    const allSlugs = new Set<string>()
    const slugToScene = new Map<string, string>()

    for (const scene of props.scenes) {
      const linked = scene.data.linkedEntities as string[] | undefined
      if (!linked) continue
      for (const link of linked) {
        const match = link.match(/\[\[(.+?)\]\]/)
        const slug = match ? match[1] : link
        if (!allSlugs.has(slug)) {
          allSlugs.add(slug)
          slugToScene.set(slug, scene.data.name as string)
        }
      }
    }

    const entities: EntityEntry[] = []
    for (const slug of allSlugs) {
      try {
        const result = await api.get<{ data: Record<string, unknown>; slug: string }>(`/api/vault/resolve/${slug}`)
        const type = (result.data.type as string) || 'lore'
        entities.push({
          slug: result.slug,
          name: (result.data.name as string) || slug,
          detail: (result.data.role as string) || (result.data.location_type as string) || (result.data.item_type as string) || '',
          sourceScene: slugToScene.get(slug) || '',
          entityType: type,
        })
      } catch {
        // Entity not found in vault
      }
    }
    return entities
  },
  { watch: [() => props.scenes] },
)

const groupedEntities = computed(() => {
  const groups: Record<string, EntityEntry[]> = {}
  for (const entity of resolvedEntities.value || []) {
    const type = entity.entityType
    if (!groups[type]) groups[type] = []
    groups[type].push(entity)
  }
  return groups
})

function openEntity(entityType: string, slug: string) {
  slideOver.open(entityType, slug)
}
</script>

<template>
  <div class="session-entities">
    <div class="entities-header">
      <h3>Session Entities</h3>
      <span class="entities-subtitle">from target scenes</span>
    </div>

    <div class="entity-groups">
      <div
        v-for="(entries, type) in groupedEntities"
        :key="type"
        class="entity-group"
      >
        <div class="group-header" :style="{ color: entityTypeConfig[type]?.color || 'var(--text-muted)' }">
          <span class="group-icon">{{ entityTypeConfig[type]?.icon || '?' }}</span>
          <span class="group-label">{{ entityTypeConfig[type]?.label || type }}</span>
          <span class="group-count">{{ entries.length }}</span>
        </div>
        <div class="group-entries">
          <div
            v-for="entity in entries"
            :key="entity.slug"
            class="entity-row"
            @click="openEntity(type, entity.slug)"
          >
            <div>
              <div class="entity-name">{{ entity.name }}</div>
              <div v-if="entity.detail" class="entity-detail">{{ entity.detail }}</div>
            </div>
            <div class="entity-source">{{ entity.sourceScene }}</div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.session-entities { margin-top: 28px; border-top: 1px solid var(--border); padding-top: 20px; }
.entities-header { display: flex; align-items: center; gap: 10px; margin-bottom: 16px; }
.entities-header h3 { color: var(--text-primary); font-size: 16px; font-weight: 600; }
.entities-subtitle { color: var(--text-muted); font-size: 12px; }
.entity-groups { display: flex; gap: 16px; flex-wrap: wrap; }
.entity-group {
  flex: 1; min-width: 200px; background: var(--bg-secondary);
  border: 1px solid var(--border); border-radius: var(--radius-lg); padding: 14px;
}
.group-header {
  display: flex; align-items: center; gap: 6px; margin-bottom: 10px;
  font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px;
}
.group-count { margin-left: auto; color: var(--text-muted); font-size: 11px; }
.group-entries { display: flex; flex-direction: column; gap: 6px; }
.entity-row {
  display: flex; justify-content: space-between; align-items: center;
  padding: 6px 8px; background: var(--bg-tertiary); border-radius: 4px; cursor: pointer;
}
.entity-row:hover { background: var(--border); }
.entity-name { color: var(--text-primary); font-size: 12px; }
.entity-detail { color: var(--text-muted); font-size: 10px; }
.entity-source { color: var(--text-muted); font-size: 10px; }
</style>
```

- [ ] **Step 2: Create SuggestionsBar.vue**

Create `components/SuggestionsBar.vue`:

```vue
<script setup lang="ts">
const props = defineProps<{
  fromThreadsCount: number
  fromPreviousCount: number
}>()

defineEmits<{
  review: []
}>()
</script>

<template>
  <div v-if="fromThreadsCount > 0 || fromPreviousCount > 0" class="suggestions-bar">
    <div class="suggestions-info">
      <span class="suggestions-icon">&#9733;</span>
      <span v-if="fromThreadsCount > 0">{{ fromThreadsCount }} scene{{ fromThreadsCount !== 1 ? 's' : '' }} suggested from open threads</span>
      <template v-if="fromThreadsCount > 0 && fromPreviousCount > 0">
        <span class="dot">&middot;</span>
      </template>
      <span v-if="fromPreviousCount > 0">{{ fromPreviousCount }} unused from last session</span>
    </div>
    <button class="review-btn" @click="$emit('review')">Review &rarr;</button>
  </div>
</template>

<style scoped>
.suggestions-bar {
  background: #1a1f1e; border: 1px solid var(--accent-border);
  border-radius: var(--radius-lg); padding: 10px 14px;
  display: flex; justify-content: space-between; align-items: center;
  margin-bottom: 14px;
}
.suggestions-info { display: flex; align-items: center; gap: 8px; color: var(--text-secondary); font-size: 12px; }
.suggestions-icon { color: var(--accent); }
.dot { color: var(--text-muted); }
.review-btn {
  background: none; border: 1px solid var(--accent-border);
  color: var(--accent); font-size: 11px; padding: 2px 8px;
  border-radius: 4px; cursor: pointer;
}
</style>
```

- [ ] **Step 3: Commit**

```bash
git add components/SessionEntities.vue components/SuggestionsBar.vue
git commit -m "feat: add SessionEntities and SuggestionsBar components"
```

---

### Task 10: SceneBrowser Component

**Files:**
- Create: `components/SceneBrowser.vue`

- [ ] **Step 1: Create SceneBrowser.vue**

Create `components/SceneBrowser.vue`:

```vue
<script setup lang="ts">
const props = defineProps<{
  visible: boolean
  sessionId: number
  existingSlugs: Set<string>
  suggestions?: {
    fromThreads: Array<{ thread: { id: number; description: string }; scenes: string[] }>
    fromPrevious: string[]
  }
}>()

const emit = defineEmits<{
  close: []
  pull: [sceneSlug: string, role: string]
}>()

const api = useApi()
const activeTab = ref<'browse' | 'search' | 'suggested'>('browse')
const searchQuery = ref('')

const { data: allScenes, refresh } = await useAsyncData(
  'scene-browser',
  () => api.get<Array<{ data: Record<string, unknown>; slug: string }>>('/api/vault/entities?type=scene'),
  { watch: [() => props.visible] },
)

const filteredScenes = computed(() => {
  if (!allScenes.value) return []
  let scenes = (allScenes.value as any)?.scene || []
  // Filter out already-pulled scenes
  scenes = scenes.filter((s: any) => !props.existingSlugs.has(s.slug))
  // Filter to pullable statuses
  scenes = scenes.filter((s: any) => {
    const status = s.data?.status
    return status === 'prepared' || status === 'skipped'
  })
  return scenes
})

const searchResults = computed(() => {
  if (!searchQuery.value.trim()) return filteredScenes.value
  const q = searchQuery.value.toLowerCase()
  return filteredScenes.value.filter((s: any) =>
    (s.data?.name as string || '').toLowerCase().includes(q)
    || (s.data?.hook as string || '').toLowerCase().includes(q)
  )
})

const displayScenes = computed(() => {
  if (activeTab.value === 'search') return searchResults.value
  return filteredScenes.value
})

function pullScene(slug: string, role: string) {
  emit('pull', slug, role)
}
</script>

<template>
  <Teleport to="body">
    <div v-if="visible" class="browser-overlay" @click.self="emit('close')">
      <div class="browser-modal">
        <div class="browser-header">
          <h3>Pull Scene into Session</h3>
          <button class="close-btn" @click="emit('close')">&times;</button>
        </div>

        <div class="browser-tabs">
          <button :class="{ active: activeTab === 'browse' }" @click="activeTab = 'browse'">Browse</button>
          <button :class="{ active: activeTab === 'search' }" @click="activeTab = 'search'">Search</button>
          <button :class="{ active: activeTab === 'suggested' }" @click="activeTab = 'suggested'">
            Suggested
            <span v-if="suggestions" class="tab-count">
              {{ (suggestions.fromThreads.reduce((a, t) => a + t.scenes.length, 0)) + suggestions.fromPrevious.length }}
            </span>
          </button>
        </div>

        <div v-if="activeTab === 'search'" class="search-box">
          <input v-model="searchQuery" placeholder="Search scenes by name or hook..." class="search-input" />
        </div>

        <div v-if="activeTab === 'suggested' && suggestions" class="suggested-section">
          <div v-if="suggestions.fromThreads.length" class="suggest-group">
            <div class="suggest-label">From open threads</div>
            <div v-for="group in suggestions.fromThreads" :key="group.thread.id" class="suggest-thread">
              <span class="thread-ref">&#8623; {{ group.thread.description }}</span>
              <div v-for="slug in group.scenes" :key="slug" class="scene-row">
                <span class="scene-row-name">{{ slug }}</span>
                <div class="pull-actions">
                  <button class="pull-btn target" @click="pullScene(slug, 'target')">Target</button>
                  <button class="pull-btn backup" @click="pullScene(slug, 'backup')">Backup</button>
                </div>
              </div>
            </div>
          </div>
          <div v-if="suggestions.fromPrevious.length" class="suggest-group">
            <div class="suggest-label">Unused from last session</div>
            <div v-for="slug in suggestions.fromPrevious" :key="slug" class="scene-row">
              <span class="scene-row-name">{{ slug }}</span>
              <div class="pull-actions">
                <button class="pull-btn target" @click="pullScene(slug, 'target')">Target</button>
                <button class="pull-btn backup" @click="pullScene(slug, 'backup')">Backup</button>
              </div>
            </div>
          </div>
        </div>

        <div v-if="activeTab !== 'suggested'" class="scene-list">
          <div v-for="scene in displayScenes" :key="scene.slug" class="scene-row">
            <div class="scene-row-info">
              <span class="scene-row-name">{{ scene.data?.name || scene.slug }}</span>
              <span class="scene-row-type">{{ scene.data?.sceneType || '' }}</span>
              <span class="scene-row-hook">{{ scene.data?.hook || '' }}</span>
            </div>
            <div class="pull-actions">
              <button class="pull-btn target" @click="pullScene(scene.slug, 'target')">Target</button>
              <button class="pull-btn backup" @click="pullScene(scene.slug, 'backup')">Backup</button>
            </div>
          </div>
          <div v-if="displayScenes.length === 0" class="empty-state">
            No available scenes found.
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.browser-overlay {
  position: fixed; inset: 0; background: rgba(0, 0, 0, 0.6);
  display: flex; align-items: center; justify-content: center; z-index: 100;
}
.browser-modal {
  background: var(--bg-primary); border: 1px solid var(--border);
  border-radius: var(--radius-lg); width: 600px; max-height: 80vh;
  display: flex; flex-direction: column;
}
.browser-header {
  display: flex; justify-content: space-between; align-items: center;
  padding: 16px 20px; border-bottom: 1px solid var(--border);
}
.browser-header h3 { color: var(--text-primary); font-size: 16px; font-weight: 600; }
.close-btn { background: none; border: none; color: var(--text-muted); font-size: 20px; cursor: pointer; }
.browser-tabs {
  display: flex; gap: 0; border-bottom: 1px solid var(--border);
}
.browser-tabs button {
  flex: 1; padding: 10px; background: none; border: none; border-bottom: 2px solid transparent;
  color: var(--text-muted); font-size: 12px; cursor: pointer;
}
.browser-tabs button.active { color: var(--accent); border-bottom-color: var(--accent); }
.tab-count {
  background: var(--accent-bg); color: var(--accent); font-size: 10px;
  padding: 1px 6px; border-radius: 8px; margin-left: 4px;
}
.search-box { padding: 12px 20px; }
.search-input {
  width: 100%; background: var(--bg-secondary); border: 1px solid var(--border);
  border-radius: var(--radius-md); color: var(--text-primary); font-size: 13px;
  padding: 8px 12px;
}
.scene-list, .suggested-section { overflow-y: auto; padding: 8px 20px 20px; }
.scene-row {
  display: flex; justify-content: space-between; align-items: center;
  padding: 8px 10px; background: var(--bg-secondary); border-radius: var(--radius-md);
  margin-bottom: 6px;
}
.scene-row-info { display: flex; flex-direction: column; gap: 2px; }
.scene-row-name { color: var(--text-primary); font-size: 13px; font-weight: 500; }
.scene-row-type { color: var(--text-muted); font-size: 10px; }
.scene-row-hook { color: var(--text-muted); font-size: 11px; font-style: italic; }
.pull-actions { display: flex; gap: 6px; }
.pull-btn {
  font-size: 11px; padding: 3px 10px; border-radius: 4px; cursor: pointer; border: 1px solid;
}
.pull-btn.target { background: var(--accent-bg); color: var(--accent); border-color: var(--accent-border); }
.pull-btn.backup { background: var(--bg-tertiary); color: var(--text-muted); border-color: var(--border); }
.suggest-group { margin-bottom: 16px; }
.suggest-label { color: var(--text-muted); font-size: 11px; margin-bottom: 8px; text-transform: uppercase; letter-spacing: 0.5px; }
.suggest-thread { margin-bottom: 8px; }
.thread-ref { color: #c084cf; font-size: 11px; display: block; margin-bottom: 4px; }
.empty-state { color: var(--text-muted); font-size: 13px; text-align: center; padding: 20px; font-style: italic; }
</style>
```

- [ ] **Step 2: Commit**

```bash
git add components/SceneBrowser.vue
git commit -m "feat: add SceneBrowser modal for pulling scenes into sessions"
```

---

### Task 11: Prep Page Assembly

**Files:**
- Rewrite: `pages/sessions/[id]/prep.vue`

- [ ] **Step 1: Rewrite prep.vue**

Replace the contents of `pages/sessions/[id]/prep.vue`:

```vue
<script setup lang="ts">
const route = useRoute()
const api = useApi()
const sessionId = Number(route.params.id)

const { data: session } = await useAsyncData(`session-${sessionId}`, () =>
  api.get<Record<string, unknown>>(`/api/sessions/${sessionId}`)
)

const { data: sessionScenes, refresh: refreshScenes } = await useAsyncData(
  `session-scenes-${sessionId}`,
  () => api.get<Array<Record<string, unknown>>>(`/api/sessions/${sessionId}/scenes`),
)

const { data: threads, refresh: refreshThreads } = await useAsyncData(
  'threads',
  () => api.get<Array<Record<string, unknown>>>('/api/threads?status=open'),
)

const { data: suggestions, refresh: refreshSuggestions } = await useAsyncData(
  `suggestions-${sessionId}`,
  () => api.get<Record<string, unknown>>(`/api/sessions/${sessionId}/suggestions`),
)

// Load full scene data from vault for each pulled scene
const sceneDataMap = ref<Record<string, { data: Record<string, unknown>; body: string; slug: string }>>({})

async function loadSceneData() {
  const map: typeof sceneDataMap.value = {}
  for (const ss of sessionScenes.value || []) {
    const slug = (ss as any).sceneSlug
    try {
      map[slug] = await api.get(`/api/vault/scene/${slug}`)
    } catch {
      // Scene may not exist in vault
    }
  }
  sceneDataMap.value = map
}

watch(sessionScenes, loadSceneData, { immediate: true })

// Thread-scene map: threadId -> scene slugs
const threadSceneMap = ref<Record<number, string[]>>({})

async function loadThreadSceneMap() {
  const map: Record<number, string[]> = {}
  for (const thread of threads.value || []) {
    const id = (thread as any).id
    try {
      map[id] = await api.get(`/api/threads/${id}/scenes`)
    } catch {
      map[id] = []
    }
  }
  threadSceneMap.value = map
}

watch(threads, loadThreadSceneMap, { immediate: true })

const targetScenes = computed(() =>
  (sessionScenes.value || []).filter((ss: any) => ss.role === 'target')
)

const backupScenes = computed(() =>
  (sessionScenes.value || []).filter((ss: any) => ss.role === 'backup')
)

const targetSceneData = computed(() =>
  targetScenes.value
    .map((ss: any) => sceneDataMap.value[ss.sceneSlug])
    .filter(Boolean)
)

const sceneNames = computed(() => {
  const names: Record<string, string> = {}
  for (const [slug, data] of Object.entries(sceneDataMap.value)) {
    names[slug] = (data.data.name as string) || slug
  }
  return names
})

const existingSlugs = computed(() =>
  new Set((sessionScenes.value || []).map((ss: any) => ss.sceneSlug))
)

// Scene threads: sceneSlug -> threads
const sceneThreads = computed(() => {
  const map: Record<string, Array<{ id: number; description: string }>> = {}
  for (const [threadIdStr, slugs] of Object.entries(threadSceneMap.value)) {
    const thread = (threads.value || []).find((t: any) => t.id === Number(threadIdStr))
    if (!thread) continue
    for (const slug of slugs) {
      if (!map[slug]) map[slug] = []
      map[slug].push({ id: (thread as any).id, description: (thread as any).description })
    }
  }
  return map
})

const showBrowser = ref(false)

async function pullScene(sceneSlug: string, role: string) {
  await api.post(`/api/sessions/${sessionId}/scenes`, { sceneSlug, role })
  showBrowser.value = false
  await refreshScenes()
  await refreshSuggestions()
}

async function updateSceneRole(sceneSlug: string, role: string) {
  await api.put(`/api/sessions/${sessionId}/scenes/${sceneSlug}`, { role })
  await refreshScenes()
}

async function updateAnnotation(sceneSlug: string, annotation: string) {
  await api.put(`/api/sessions/${sessionId}/scenes/${sceneSlug}`, { annotation })
  await refreshScenes()
}

async function removeScene(sceneSlug: string) {
  await api.del(`/api/sessions/${sessionId}/scenes/${sceneSlug}`)
  await refreshScenes()
  await refreshSuggestions()
}

async function createThread() {
  const description = prompt('Thread description:')
  if (!description) return
  await api.post('/api/threads', { description, sourceSessionId: sessionId })
  await refreshThreads()
}

function createSceneForThread(threadId: number) {
  navigateTo(`/world/scene/new?threadId=${threadId}`)
}

async function startSession() {
  await api.put(`/api/sessions/${sessionId}`, { phase: 'run' })
  navigateTo(`/sessions/${sessionId}/run`)
}

const fromThreadsCount = computed(() => {
  const s = suggestions.value as any
  if (!s?.fromThreads) return 0
  return s.fromThreads.reduce((a: number, t: any) => a + t.scenes.length, 0)
})

const fromPreviousCount = computed(() => {
  const s = suggestions.value as any
  return s?.fromPrevious?.length || 0
})
</script>

<template>
  <div class="prep-layout">
    <div class="prep-main">
      <div class="phase-header">
        <div class="phase-info">
          <span class="session-label">{{ session?.vaultSessionSlug }}</span>
          <div class="phase-tabs">
            <span class="phase-tab active">Prep</span>
            <span class="phase-tab">Run</span>
            <span class="phase-tab">Recap</span>
          </div>
        </div>
        <div class="header-actions">
          <kbd class="kbd">Cmd+K</kbd>
          <button class="start-btn" @click="startSession">Start Session &rarr;</button>
        </div>
      </div>

      <!-- Last Session Recap Placeholder -->
      <div class="recap-slot">
        <span class="recap-label">Last Session</span>
        <span class="recap-placeholder">Recap content will appear here once recap phase is built</span>
      </div>

      <!-- Suggestions Bar -->
      <SuggestionsBar
        :from-threads-count="fromThreadsCount"
        :from-previous-count="fromPreviousCount"
        @review="showBrowser = true; /* switch to suggested tab */"
      />

      <!-- Target Scenes -->
      <div class="section-header">
        <div>
          <h2>Target Scenes</h2>
          <span class="section-subtitle">scenes you intend to run</span>
        </div>
        <button class="pull-btn" @click="showBrowser = true">+ Pull Scene</button>
      </div>

      <div class="scene-grid">
        <SceneCard
          v-for="ss in targetScenes"
          :key="(ss as any).sceneSlug"
          :scene="sceneDataMap[(ss as any).sceneSlug]"
          :role="'target'"
          :annotation="(ss as any).annotation"
          :threads="sceneThreads[(ss as any).sceneSlug]"
          @update:role="updateSceneRole((ss as any).sceneSlug, $event)"
          @update:annotation="updateAnnotation((ss as any).sceneSlug, $event)"
          @remove="removeScene((ss as any).sceneSlug)"
          v-if="sceneDataMap[(ss as any).sceneSlug]"
        />
      </div>

      <!-- Backup Scenes -->
      <div class="section-header backup-header">
        <div>
          <h2 class="backup-title">Backup Scenes</h2>
          <span class="section-subtitle">could happen, not planned</span>
        </div>
        <button class="pull-btn backup" @click="showBrowser = true">+ Pull Backup</button>
      </div>

      <div class="scene-grid">
        <SceneCard
          v-for="ss in backupScenes"
          :key="(ss as any).sceneSlug"
          :scene="sceneDataMap[(ss as any).sceneSlug]"
          :role="'backup'"
          :annotation="(ss as any).annotation"
          :threads="sceneThreads[(ss as any).sceneSlug]"
          @update:role="updateSceneRole((ss as any).sceneSlug, $event)"
          @update:annotation="updateAnnotation((ss as any).sceneSlug, $event)"
          @remove="removeScene((ss as any).sceneSlug)"
          v-if="sceneDataMap[(ss as any).sceneSlug]"
        />
        <div class="empty-pull-card" @click="showBrowser = true">
          + Pull backup scene
        </div>
      </div>

      <!-- Session Entities -->
      <SessionEntities :scenes="targetSceneData" />
    </div>

    <!-- Thread Sidebar -->
    <ThreadSidebar
      :threads="(threads as any) || []"
      :session-scenes="(sessionScenes as any) || []"
      :thread-scene-map="threadSceneMap"
      :scene-names="sceneNames"
      @create-thread="createThread"
      @create-scene="createSceneForThread"
    />

    <!-- Scene Browser Modal -->
    <SceneBrowser
      :visible="showBrowser"
      :session-id="sessionId"
      :existing-slugs="existingSlugs"
      :suggestions="suggestions as any"
      @close="showBrowser = false"
      @pull="pullScene"
    />
  </div>
</template>

<style scoped>
.prep-layout { display: flex; height: 100%; }
.prep-main { flex: 1; overflow-y: auto; padding: 20px 24px; }

.phase-header {
  display: flex; justify-content: space-between; align-items: center;
  margin-bottom: 16px;
}
.phase-info { display: flex; align-items: center; gap: 12px; }
.session-label { color: var(--accent); font-weight: 600; font-size: 14px; }
.phase-tabs { display: flex; gap: 8px; }
.phase-tab { color: var(--text-muted); font-size: 13px; padding: 2px 8px; border-radius: 4px; }
.phase-tab.active { color: var(--text-primary); background: var(--bg-tertiary); }
.header-actions { display: flex; align-items: center; gap: 12px; }
.kbd {
  color: var(--text-muted); border: 1px solid var(--border);
  border-radius: 4px; padding: 2px 8px; font-size: 11px;
}
.start-btn {
  background: var(--accent-bg); border: 1px solid var(--accent-border);
  color: var(--accent); padding: 6px 16px; border-radius: var(--radius-md);
  font-size: 12px; cursor: pointer;
}
.start-btn:hover { border-color: var(--accent); }

.recap-slot {
  background: var(--bg-secondary); border: 1px dashed var(--border);
  border-radius: var(--radius-lg); padding: 12px 16px; margin-bottom: 16px;
  display: flex; align-items: center; gap: 10px;
}
.recap-label { color: var(--text-muted); font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px; }
.recap-placeholder { color: var(--text-muted); font-size: 13px; font-style: italic; }

.section-header {
  display: flex; justify-content: space-between; align-items: center;
  margin-bottom: 12px;
}
.section-header h2 { color: var(--text-primary); font-size: 16px; font-weight: 600; }
.section-subtitle { color: var(--text-muted); font-size: 12px; }
.backup-header { margin-top: 24px; }
.backup-title { color: var(--text-secondary) !important; }

.pull-btn {
  background: none; border: 1px solid var(--accent-border);
  color: var(--accent); font-size: 12px; padding: 4px 12px;
  border-radius: 4px; cursor: pointer;
}
.pull-btn.backup { color: var(--text-muted); border-color: var(--border); }

.scene-grid { display: flex; flex-wrap: wrap; gap: 12px; }

.empty-pull-card {
  border: 1px dashed var(--border); border-radius: var(--radius-lg);
  padding: 16px; min-width: 260px; max-width: 380px; flex: 1;
  display: flex; align-items: center; justify-content: center;
  color: var(--text-muted); font-size: 13px; cursor: pointer;
  opacity: 0.5;
}
.empty-pull-card:hover { opacity: 0.8; border-color: var(--accent); }
</style>
```

- [ ] **Step 2: Start the dev server and verify the prep page loads**

Run: `npm run dev`

Navigate to a session's prep page. Verify:
- Phase header renders with Prep/Run/Recap tabs and Start Session button
- Recap placeholder slot shows
- Suggestions bar shows (or hides if no suggestions)
- Target and Backup scene sections render with Pull buttons
- Thread sidebar renders on the right
- Scene browser modal opens on Pull click

- [ ] **Step 3: Commit**

```bash
git add pages/sessions/\[id\]/prep.vue
git commit -m "feat: rewrite prep page with scene-first layout, thread sidebar, entity panel"
```

---

### Task 12: Cleanup and Integration Verification

**Files:**
- Modify: `server/utils/db.ts` (if any remaining references to old tables)

- [ ] **Step 1: Search for stale references to situations, old threads, scene_meta**

Run:
```bash
grep -r "situation" server/ pages/ components/ composables/ --include="*.ts" --include="*.vue" -l
grep -r "scene_meta\|sceneMeta\|getSceneMeta\|upsertSceneMeta" server/ pages/ components/ --include="*.ts" --include="*.vue" -l
```

Remove or update any remaining references.

- [ ] **Step 2: Run all tests**

Run: `npx vitest run`
Expected: All tests pass. Old situation/thread tests were replaced in Task 1-2.

- [ ] **Step 3: Start dev server and do a full walkthrough**

Run: `npm run dev`

Test the full flow:
1. Create a session (should start in prep phase)
2. Navigate to prep page
3. Create a thread via the sidebar
4. Open scene browser and pull a scene as target
5. Pull another scene as backup
6. Verify scene cards display with correct styling (target = full color, backup = dimmed)
7. Verify thread sidebar shows coverage (or uncovered indicator)
8. Verify entity panel appears below target scenes
9. Test annotation editing on a scene card
10. Test moving a scene between target and backup via context menu
11. Test removing a scene from session
12. Click "Start Session" to transition to run phase

- [ ] **Step 4: Commit any fixes**

```bash
git add -A
git commit -m "fix: cleanup stale references and integration fixes"
```
