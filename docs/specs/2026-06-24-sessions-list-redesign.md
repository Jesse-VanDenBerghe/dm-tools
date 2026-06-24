# Sessions List Redesign

**Date:** 2026-06-24
**Status:** Approved

## Problem

The current sessions list has three issues:
1. Session creation requires typing a raw vault slug into a text input that looks like a search box.
2. Session order is tied to the slug name (e.g. "session-005"), which drifts out of sync when sessions are deleted or reordered.
3. Phase state (prep/run/recap/finished) is shown only as a small text badge with no visual hierarchy between active and archived sessions.

## Design

### Layout: four stacked sections

The page presents sessions in four zones, top to bottom. Sections with no members are hidden.

```
+------------------------------------------+
| Sessions                   + New Session  |
+------------------------------------------+
| RUNNING ─────────────────────────────── |
|  3  The Siege of Emberfall    [Running]  |
+------------------------------------------+
| READY TO RUN ───────────────────────── |
| ⠿  The Wandering Merchant     [Ready]   |
+------------------------------------------+
| IN PREPARATION ─────────────────────── |
| ⠿  Untitled Session           [Prep]    |
| ⠿  Untitled Session           [Prep]    |
+------------------------------------------+
| ARCHIVE ────────────────────────────── |
|  2  A Deal in the Dark  [Finished] Jun 10|
|  1  The Wayfarer's Inn  [Finished] Jun 3 |
+------------------------------------------+
```

- **Running** -- the one live session. Green left-bar accent. Hidden when no session is running.
- **Ready to Run** -- sessions promoted from prep. Copper left-bar. Draggable (DM can order multiple). Hidden when empty.
- **In Preparation** -- draft sessions. Draggable. Shows empty-state prompt when empty.
- **Archive** -- sessions that have been run, ordered by `run_started_at` DESC. Includes sessions in `recap` phase (shown with a Recap badge). Read-only order.

Rows are open (no card border, no fill). State is communicated by the left accent bar and phase badge only. Drag grips appear on anything manually orderable (prep and ready rows).

### Session creation

The "+ New Session" button in the page header creates a session with `phase: 'prep'` and adds it to the bottom of the In Preparation list. No text input required. The new row is added inline -- the DM is not navigated away. The session gets a stable vault slug of `session-{db-id}` at creation.

The display name is "Untitled Session" (italic, muted) until a title is set.

### Session ordering and numbering

**Manual order (prep and ready):** A `sort_order` INTEGER column on the sessions table stores the DM's preferred sequence within each phase. Drag-to-reorder calls a PATCH endpoint that updates `sort_order` for the affected rows. Sort order is shared across prep and ready -- the DM sees one unified queue when promoting/demoting.

**Locked order (run, recap, finished):** When a session transitions to `run`, `run_started_at` is stamped. The archive sorts by this timestamp. The session's position in history is now immutable.

**Session number:** An auto-incrementing `session_number` INTEGER column, assigned at the moment a session transitions to `run`. It is the Nth session ever run in the campaign (not a slug component). Shown in archive rows as `#1`, `#2`, etc. and in the running row.

### Phase lifecycle

```
prep → ready → run → recap → finished
```

- **prep → ready:** "Mark ready" button appears on hover over a prep row. Clicking it sets `phase = 'ready'`. A "Move back to prep" affordance (small secondary button) is available on hover over a ready row.
- **ready → run:** Clicking a ready row navigates to `/sessions/{id}/prep` (the existing prep view, which already hosts the "Start Session" button). No new page is needed. On transition: stamps `run_started_at`, assigns `session_number` (next integer after the highest existing `session_number` in the campaign), sets `phase = 'run'`. If another session is already in `run` phase, the server returns a 409 and the client shows an inline error.
- **run → recap / recap → finished:** Unchanged from existing flow.

Only one session can be in `run` phase at a time (enforced server-side).

### Session title and vault slug

**At creation:** vault slug is `session-{db-id}` (e.g. `session-42`). Stable, based on DB primary key.

**During recap:** The recap step gains a "Session title" field alongside the existing DM notes and player-facing summary. An AI-generated title suggestion is provided (same pattern as the existing AI recap generation). The DM can accept, edit, or ignore it.

**At finish:** If a title was set, the vault file is renamed from `session-{id}.md` to `session-{number}-{title-slug}.md` (e.g. `session-3-the-siege-of-emberfall.md`). The `vault_session_slug` column is updated to match. If no title was set, the slug stays as `session-{id}`.

The display name in the sessions list is the title if set, otherwise "Untitled Session".

### Empty states

- **Running:** section hidden entirely.
- **Ready to Run:** section hidden entirely.
- **In Preparation (empty):** shows a muted prompt -- "No sessions in preparation -- click New Session to start one."
- **Archive (empty):** shows a muted prompt -- "No sessions played yet."

## Data model changes

### `sessions` table additions

| Column | Type | Notes |
|---|---|---|
| `sort_order` | INTEGER NOT NULL DEFAULT 0 | Manual order within prep/ready zone |
| `session_number` | INTEGER NULLABLE | Assigned at run transition; Nth session run |
| `run_started_at` | TEXT NULLABLE | ISO datetime, stamped on → run transition |
| `title` | TEXT NULLABLE | Display title, set during recap |

Phase column gains new valid value: `'ready'`.

### New API endpoints

| Method | Path | Purpose |
|---|---|---|
| `PATCH` | `/api/sessions/reorder` | Update `sort_order` for a list of session ids |
| `POST` | `/api/sessions/[id]/mark-ready` | Set `phase = 'ready'` |
| `POST` | `/api/sessions/[id]/mark-prep` | Demote `phase` back to `'prep'` |

Existing `POST /api/sessions/[id]/finish` is updated to handle the vault slug rename when a title is present.

The existing session list endpoint (`GET /api/sessions`) is updated to return `sort_order`, `session_number`, `run_started_at`, and `title`.

## Out of scope

- Deleting sessions (no delete affordance in this design).
- Bulk operations.
- Session search or filter.
- Cross-campaign session views.
