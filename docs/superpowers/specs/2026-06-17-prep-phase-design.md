# Prep Phase Design

**Goal:** Build the session preparation view -- the first phase of the prepare -> run -> summarize lifecycle. The DM pulls vault scenes into a session, organizes them as target or backup, reviews open plot threads, and gets a structured entity reference before starting play.

**Architecture:** Thin session layer. Scenes are vault entities (source of truth). The DB stores only pointers (session-scene associations, thread-scene links, session annotations). Scene content is read fresh from the vault on every load. No caching, no copies.

**Depends on:** Scene Builder spec (2026-06-17-scene-builder-design.md) -- scenes must exist as a vault entity type before this feature works.

---

## Scope

**In scope:**
- Prep phase page with scene-first layout
- Session-scene association: pull scenes from the vault into a session as target or backup
- Session annotations on scene cards (stored in DB, not vault)
- Campaign-level thread management (threads outlive individual sessions)
- Many-to-many thread-scene linking (DB only)
- Thread sidebar with coverage indicators (target vs backup vs uncovered)
- Smart suggestions bar (unused scenes from last session, scenes linked to open threads)
- Session entities panel grouped by type, auto-aggregated from target scenes only
- Scene status lifecycle updates (prepared -> active when pulled in, used/skipped after session)
- "Start Session" transition to run phase
- Browse/search/suggest flows for pulling scenes

**Out of scope (future work):**
- AI generation during prep (deferred to AI integration pass)
- Last session recap content (depends on recap phase design)
- Prep checklist (dropped -- thread coverage and scene status are sufficient)
- Run phase and recap phase (separate specs)

---

## Data Model

### Scene Entity (vault -- already defined in scene builder spec)

Frontmatter fields used by the prep phase:
```yaml
type: scene
name: string
sceneType: combat | social | exploration | puzzle | roleplay | travel
status: draft | prepared | used | skipped | retired
hook: string                   # trigger hint, e.g. "Party asks about curing Kira"
linkedEntities: wiki-link[]    # [[maren]], [[thornfield]], [[moonpetal-herb]]
tags: string[]
```

**Note:** The scene builder spec defines `name`, `sceneType`, `hook`, and `linkedEntities`. This spec adds `status` to the scene frontmatter schema (the prep phase needs it for lifecycle tracking). The `type` and `tags` fields are standard across all vault entity types.

Body is free-form markdown with `## Header`-delimited sections (Description, DM Notes, Challenge, Outcomes). The prep phase reads scene content from the vault but only writes to update the `status` field.

### Threads Table (DB, campaign-level)

Replaces the existing per-session `threads` table. Threads are now campaign-scoped -- they outlive individual sessions.

```sql
CREATE TABLE threads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  description TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'active',  -- urgent | active | background
  status TEXT NOT NULL DEFAULT 'open',      -- open | resolved
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  resolved_at TEXT,
  source_session_id INTEGER                 -- nullable, which session spawned this thread
);
```

### Session Scenes Table (DB)

Join table linking sessions to vault scenes. Each row is a scene pulled into a session.

```sql
CREATE TABLE session_scenes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  scene_slug TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'target',      -- target | backup
  annotation TEXT,                          -- optional session-specific DM note
  sort_order INTEGER NOT NULL DEFAULT 0,
  UNIQUE(session_id, scene_slug)
);
```

### Thread Scenes Table (DB)

Many-to-many join between threads and scenes. A thread can have multiple scenes addressing it. A scene can address multiple threads.

```sql
CREATE TABLE thread_scenes (
  thread_id INTEGER NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
  scene_slug TEXT NOT NULL,
  PRIMARY KEY (thread_id, scene_slug)
);
```

### Migration from Existing Schema

- Drop the existing `situations` table (replaced by `session_scenes`)
- Drop the existing `threads` table and recreate as campaign-scoped (no `session_id` FK)
- Drop the existing `scene_meta` table (replaced by `thread_scenes` + `session_scenes`)
- Add `session_scenes` and `thread_scenes` tables

---

## API Routes

### Threads (campaign-level)

| Method | Route | Description |
|--------|-------|-------------|
| GET | `/api/threads` | List all threads, filterable by `?status=open` or `?status=resolved` |
| POST | `/api/threads` | Create thread: `{ description, priority?, source_session_id? }` |
| PUT | `/api/threads/:id` | Update thread fields (description, priority, status, resolved_at) |
| DELETE | `/api/threads/:id` | Delete a thread |

### Thread-Scene Links

Thread-scene associations are DB-only (not vault data), so these routes live under `/api/threads/`.

| Method | Route | Description |
|--------|-------|-------------|
| GET | `/api/threads/:id/scenes` | List scene slugs linked to a thread |
| PUT | `/api/threads/:id/scenes` | Set linked scenes: `{ scene_slugs: string[] }` (replaces all) |
| GET | `/api/threads/by-scene/:slug` | List threads linked to a scene (reverse lookup) |

### Session Scenes

| Method | Route | Description |
|--------|-------|-------------|
| GET | `/api/sessions/:id/scenes` | List scenes pulled into this session (with role, annotation, sort_order) |
| POST | `/api/sessions/:id/scenes` | Pull a scene in: `{ scene_slug, role?, annotation? }` |
| PUT | `/api/sessions/:id/scenes/:sceneSlug` | Update role, annotation, or sort_order |
| DELETE | `/api/sessions/:id/scenes/:sceneSlug` | Remove scene from session |

### Suggestions

| Method | Route | Description |
|--------|-------|-------------|
| GET | `/api/sessions/:id/suggestions` | Returns: scenes linked to open threads not yet in this session + scenes that were in the previous session but not used (status = skipped) |

---

## Scene Status Lifecycle

Scene status is stored in the vault frontmatter. The prep phase updates it:

```
draft ---------> prepared (when DM marks scene as ready in the scene builder)
prepared ------> active   (when pulled into a session via POST /api/sessions/:id/scenes)
active --------> used     (during run/recap phase -- out of scope for this spec)
active --------> skipped  (during recap phase when scene wasn't activated -- out of scope)
prepared ------> retired  (DM manually retires a scene)
skipped -------> prepared (scene returns to pool, available to pull again)
used ----------> retired  (optional, DM archives a used scene)
```

The prep phase only performs the `prepared -> active` transition. Other transitions happen in the run/recap phases.

When a scene is removed from a session (DELETE), its status reverts from `active` back to `prepared`.

---

## UI Layout

### Page Structure

```
+------------------------------------------------------------------+
| Session 4  |  [Prep]  Run  Recap        Cmd+K  Start Session ->  |
+------------------------------------------------------------------+
|                                          |                       |
|  [Last Session Recap - placeholder]      |  OPEN THREADS         |
|                                          |  sidebar              |
|  [Suggestions bar]                       |                       |
|                                          |  Thread 1 (covered)   |
|  TARGET SCENES                   [+Pull] |    - scene A (target) |
|  +--------+ +--------+ +--------+       |    - scene B (target) |
|  | card 1 | | card 2 | | card 3 |       |                       |
|  +--------+ +--------+ +--------+       |  Thread 2 (backup)    |
|                                          |    - scene C (backup) |
|  BACKUP SCENES               [+Pull]    |                       |
|  +--------+ +--------+                  |  Thread 3 (uncovered) |
|  | card 4 | | +pull  |                  |    [+ Create scene]   |
|  +--------+ +--------+                  |                       |
|                                          |  [+ Add thread]       |
|  ─────────────────────────────────       |                       |
|  SESSION ENTITIES (from targets)         |                       |
|  NPCs | Locations | Items                |                       |
|                                          |                       |
+------------------------------------------------------------------+
```

### Main Area Components

**Last Session Recap Slot:** Dashed placeholder container at the top. Displays a message indicating recap content will appear once the recap phase is designed. Reserved space, no functionality.

**Suggestions Bar:** A compact teal-tinted bar below the recap slot. Shows counts: "N scenes suggested from open threads" and "N unused from last session." A "Review" button opens a modal/dropdown listing the suggested scenes with one-click "Pull as target" / "Pull as backup" actions.

**Target Scenes Section:** Header reads "Target Scenes" with subtitle "scenes you intend to run." A "+ Pull Scene" button opens the scene browser. Scene cards are displayed in a responsive flex grid (min-width 260px, max-width 380px per card). Cards have a colored left border matching the scene type color.

**Backup Scenes Section:** Header reads "Backup Scenes" with subtitle "could happen, not planned." Same grid layout but cards render at reduced opacity (75%) with gray left borders. A dashed empty-state card invites pulling more backup scenes.

**Session Entities Panel:** Below the scenes, separated by a horizontal rule. Header reads "Session Entities" with subtitle "from target scenes." Entities are grouped into cards by type (NPCs, Locations, Items, etc.). Each type card shows: type icon + label + count, then a list of entity rows. Each row shows entity name, a brief descriptor (role, location_type, etc.), and the source scene name. Clicking an entity opens it in the slide-over. Only entities from target scenes appear here.

### Scene Card Contents

Each scene card displays:
1. **Name** (bold, top-left)
2. **Scene type badge** (top-right, color-coded: roleplay=teal, combat=red, exploration=amber, etc.)
3. **Description** (gray text, first ~2 lines of the Description body section or hook)
4. **Linked entity chips** (color-coded by entity type: NPC=teal, Location=blue, Item=amber, etc.)
5. **Thread badges** (purple, showing which threads this scene addresses)
6. **Trigger hint** (italic, bottom, from the `hook` frontmatter field)
7. **Session annotation** (if present, below a separator line, with a pencil icon)

Clicking a card opens the full scene in the slide-over panel. A context menu (three-dot or right-click) offers: "Move to target/backup", "Edit annotation", "Remove from session."

### Thread Sidebar

Right sidebar, 280px wide. Header shows "Open Threads" with coverage summary ("N covered, N uncovered").

Each thread card shows:
- Thread description (bold)
- Priority badge (urgent=red, active=amber, background=gray)
- Brief text
- List of linked scenes with their role (target/backup) -- each as a teal checkmark + scene name + role label
- Left border color: teal if covered by at least one target scene, gray if covered by backup only, orange if uncovered

Uncovered threads show an orange "No scene prepared" indicator and a "+ Create scene" action that navigates to the scene builder with the thread pre-linked.

Bottom of sidebar: "+ Add thread" button to create a new thread inline.

### Pull Scene Flow

The "+ Pull Scene" button opens a modal/panel with three tabs or sections:

1. **Browse** -- lists vault scenes filtered by status (prepared, skipped). Filterable by scene type and tags. Shows scene name, type, hook, linked entities.
2. **Search** -- text search across scene names, hooks, and linked entity names.
3. **Suggested** -- same content as the suggestions bar: scenes from open threads and unused scenes from the previous session.

Each scene in the browser has "Pull as target" and "Pull as backup" buttons. Pulling a scene creates a `session_scenes` row and updates the scene's vault status from `prepared` to `active`.

---

## Interactions

### Pulling a Scene

1. DM clicks "+ Pull Scene" (target section) or "+ Pull Backup" (backup section)
2. Scene browser opens, defaulting to "Browse" tab filtered to `status: prepared` or `status: skipped`
3. DM finds a scene and clicks "Pull as target" or "Pull as backup"
4. Frontend calls `POST /api/sessions/:id/scenes { scene_slug, role }`
5. Server creates `session_scenes` row and updates scene vault frontmatter status to `active`
6. Prep view refreshes: scene appears in the appropriate section, entity panel updates

### Moving a Scene Between Target and Backup

1. DM opens context menu on a scene card
2. Selects "Move to backup" or "Move to target"
3. Frontend calls `PUT /api/sessions/:id/scenes/:slug { role: 'backup' | 'target' }`
4. Card moves between sections, entity panel updates (adding or removing entities)

### Removing a Scene from Session

1. DM opens context menu on a scene card
2. Selects "Remove from session"
3. Frontend calls `DELETE /api/sessions/:id/scenes/:slug`
4. Server deletes the `session_scenes` row and reverts scene vault status from `active` to `prepared`
5. Scene disappears from prep view

### Adding a Session Annotation

1. DM clicks the annotation area on a scene card (or "Edit annotation" from context menu)
2. An inline text input appears below the card separator
3. DM types a note (e.g., "Spring this early -- Kira's player can't stay late")
4. On blur/enter, frontend calls `PUT /api/sessions/:id/scenes/:slug { annotation: '...' }`

### Creating a Thread

1. DM clicks "+ Add thread" in the sidebar
2. An inline form appears: text input for description, priority dropdown (defaults to "active")
3. On submit, frontend calls `POST /api/threads { description, priority }`
4. Thread appears in the sidebar as uncovered

### Linking a Thread to a Scene

Managed from two places:
- **Scene builder:** When editing a scene, threads can be linked via the thread-scene API.
- **Thread sidebar:** Uncovered threads have a "+ Create scene" action that opens the scene builder with the thread pre-linked.
- **Pull scene flow:** When reviewing suggested scenes (which are suggested based on thread links), pulling them inherits the thread association.

### Starting the Session

1. DM clicks "Start Session" button
2. Frontend calls `PUT /api/sessions/:id { phase: 'run' }`
3. Router navigates to the run phase page
4. All pulled scenes (target + backup) carry over to the run phase as the situation toolkit

---

## Suggestions Logic

`GET /api/sessions/:id/suggestions` returns two categories:

**Thread-suggested scenes:** For each open thread, find scenes linked via `thread_scenes` that have status `prepared` and are NOT already in this session's `session_scenes`. Return them grouped by thread.

**Carryover scenes:** Find scenes that were in the previous session (by `session_id` order) with status `skipped`. These are scenes the DM prepared last time but didn't use.

Response shape:
```json
{
  "from_threads": [
    { "thread": { "id": 1, "description": "..." }, "scenes": ["scene-slug-1"] }
  ],
  "from_previous": ["scene-slug-2", "scene-slug-3"]
}
```

---

## Components

New Vue components needed:

| Component | Purpose |
|-----------|---------|
| `PrepView.vue` | Main prep phase page layout (or refactor existing `prep.vue`) |
| `SceneCard.vue` | Scene card for target/backup display (name, type, entities, threads, annotation) |
| `ThreadSidebar.vue` | Right sidebar with thread list and coverage indicators |
| `ThreadCard.vue` | Individual thread display with linked scenes and actions |
| `SessionEntities.vue` | Entity reference panel grouped by type |
| `EntityTypeGroup.vue` | Single type group (NPCs, Locations, etc.) within the entity panel |
| `SceneBrowser.vue` | Modal/panel for browsing, searching, and pulling scenes |
| `SuggestionsBar.vue` | Compact bar showing suggestion counts with review action |

Reused existing components:
- `SlideOver` -- for viewing full scene details on card click
- `EntityCard` -- possibly within the entity panel rows
- `CommandPalette` -- Cmd+K search includes scenes

---

## Visual Design

Follows the Clean Slate theme (dark gray #141414, teal accent #2ab5a0).

**Scene type colors:**
- roleplay: teal (#2ab5a0)
- combat: red (#e05555)
- exploration: amber (#e0a030)
- social: teal (#2ab5a0)
- puzzle: purple (#a07cd4)
- travel: blue (#6a9fd8)

**Entity type colors** (existing):
- NPC: teal (#2ab5a0)
- Location: blue (#6a9fd8)
- Item: amber (#e0a030)
- Faction: purple (#a07cd4)
- Lore: gray (#999)

**Thread badges on scene cards:** Purple (#c084cf) with dark purple background (#1f1a2a), matching no existing entity type to avoid confusion.

**Thread sidebar coverage borders:**
- Covered by target: teal left border
- Covered by backup only: gray left border
- Uncovered: orange left border

**Backup scene styling:** 75% opacity, gray left border, slightly muted compared to target cards.
