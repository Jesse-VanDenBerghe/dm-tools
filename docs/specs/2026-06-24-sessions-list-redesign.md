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

**Locked order (run, recap, finished):** When a session first transitions to `run`, `run_started_at` is stamped. The archive sorts by this timestamp. Returning to prep with Preserve retains it; Reset clears it so the next start uses a fresh timestamp.

**Session number:** An auto-incrementing `session_number` INTEGER column, assigned the first time a session transitions to `run`. It is the Nth session ever run in the campaign (not a slug component). Returning to prep and restarting retains this number in either mode. Shown in archive rows as `#1`, `#2`, etc. and in the running row.

### Phase lifecycle

```
prep → ready → run → recap → finished
```

- **prep → ready:** "Mark ready" button appears on hover over a prep row. Clicking it sets `phase = 'ready'`. A "Move back to prep" affordance (small secondary button) is available on hover over a ready row.
- **ready → run:** Clicking a ready row navigates to `/sessions/{id}/prep` (the existing prep view, which already hosts the "Start Session" button). No new page is needed. On first transition: stamps `run_started_at`, assigns `session_number` (next integer after the highest existing `session_number` in the campaign), sets `phase = 'run'`. Subsequent starts retain the number and any preserved timestamp. If another session is already in `run` phase, the server returns a 409 and the client shows an inline error.
- **run → recap / recap → finished:** Unchanged from existing flow.
- **run → prep:** **Back to prep** is available in the running session's phase controls and sessions-list row. A dialog defaults to **Preserve**: keep the timeline, active scene, combat, beat usage, and original start timestamp. **Reset** requires an explicit choice and submission: clear the timeline and linked follow-ups, live combat and attack/action history, active scene, beat usage, death moves, and recap state, and clear the start timestamp. Both retain the session number, library templates, prepared scenes/flow/encounter references, campaign Fear, and vault character sheets. Countdown configuration and progress are retained rather than guessing their prep-time starting values. Reset is blocked while a character-sheet sync is pending. Pending attacks/actions cannot be created or applied while back in prep; existing sync recovery remains available.

Only one session can be in `run` phase at a time (enforced server-side).

Phase transitions update the shared session cache from the server response before navigation, so the destination header immediately reflects Prep, Run, or Recap rather than reusing the previous phase.

### Preparation scene board

Prep uses three columns instead of adding scenes one at a time:

- **Unused:** campaign scenes not selected for this session, excluding draft and retired scenes. Search filters this column only.
- **Primary:** planned scenes in run order. Existing target scenes appear here.
- **Backup:** alternate scenes available during play.

Drag cards between columns. For keyboard navigation, focus a scene title and use the left/right arrow keys to move it to an adjacent column. Drag within Primary or Backup to reorder, or use the up/down buttons. Clicking a scene title opens the side panel; Escape closes it without leaving prep.

Moving a scene to Unused removes only its session flow block, not the scene in the vault. Column changes and ordering save immediately using the existing session flow API. Primary maps to the existing `scene` block type; Backup maps to `backup`. No new world-entity status is introduced.

Existing flow notes remain in the run flow and are available read-only below the board. Prep no longer offers note creation or editing. Moving scenes does not delete or alter note content.

Markdown tables in entity details, side-panel previews, run scenes, proposal previews, and AI messages share styled headers, padded cells, row separators, and alternating row backgrounds. Wide tables scroll within their own focusable container rather than stretching the page or side panel. Markdown column alignment, inline formatting, and clickable entity references are preserved; the vault files are unchanged.

### Adversary and environment libraries

The sidebar has campaign-scoped **Adversaries** and **Environments** libraries. Reusable entries live in the vault at `world/adversaries/` and `world/environments/` (or the campaign's configured entity paths), not in session tables.

Create and edit full Daggerheart stat blocks: adversary tier/role, difficulty, HP/stress, damage thresholds, attack modifier/name/range/damage/type, motives/tactics and experiences; environment tier/type, difficulty, impulses and potential adversaries. Descriptions and named Passive/Action/Reaction features use the Markdown body. Stat blocks appear on detail pages and in side-panel previews.

Scene details provide **Attach from library**. Attach adversaries with counts and environments as references, preserving the scene text. Successful attachments, count changes, and detachments appear immediately without reloading the page. Scene frontmatter uses:

```yaml
adversaries:
  - slug: raider
    count: 2
environments:
  - frozen-trail
```

The prep **Encounter roster** can pull entries directly from the libraries or pull a scene's attached encounter. Copies retain the complete stat block and feature text in campaign SQLite session state. Repeated scene pulls fill missing copies without duplicating already prepared entries. Library edits, lower scene counts, or detached scene references do not alter existing session copies; remove unwanted copies from the roster explicitly.

During Run, **Start combat** in the active scene's encounter panel starts a fresh combat and switches to the Combat tab. If combat is already running, confirmation is required to end it first; cancelling leaves it unchanged. Startup is atomic: scene adversary counts become fresh combatants with complete stat blocks, old enemies are removed, and party HP/stress/conditions are retained. Attached environments become encounter-specific reference cards alongside combat, not combatants; unrelated roster environments are not included. The session roster can still be managed in Tools, and prepared adversaries can be added to active combat using their authoritative session snapshots. Combat changes never rewrite library templates. The previous quick-adversary entry remains available for improvisation.

Combat's **Prepared** cards show each library adversary once, using its latest session snapshot, regardless of copy counts or repeated combat starts. Each click adds another independent combatant; the card remains available. Distinct library entries and individually prepared quick adversaries remain separate, even when their names match. Stored roster copies are retained.

### Combat workbench and single-target attacks

The Combat tab separates **Party**, **Adversaries**, and the selected combatant's **Reference**. Full names and clone numbers identify individual combatants. Full-width health bars show green at half health or above, copper below half, and red below one-quarter or when down; numeric HP and adjustment controls remain visible. Each roster scrolls independently on desktop; narrower screens stack the reference below the rosters. The DM tracks HP, conditions, and adversary Stress. Player Hope, Stress, and armor-slot counters stay with the players and are not duplicated in the Run interface. Direct damage and death-move controls remain available. Prepared adversaries are a collapsible reinforcement list rather than competing with the active roster.

Drag a combatant card onto an opposing combatant, or choose **Act against...** and click the target. The card's name and noninteractive areas are draggable; resource controls, menus, and form inputs retain their normal behavior. Both directions open the same contextual attack dialog. Adversary standard attacks use server-generated d20 rolls, with optional advantage/disadvantage, compared against the player's Evasion; successful attacks roll the saved damage expression. Player attacks use entered table-roll totals and final damage, with an explicit critical-success option. Entered damage already includes proficiency, critical damage, and bonuses and is never doubled again.

The dialog previews thresholds, armor mitigation, and before/after HP. The player confirms armor use for that hit; severity is reduced without checking or spending stored armor slots. **Apply result** changes HP and records the interaction; **Record miss** logs a miss without HP or armor changes. Both spend the configured Fear cost for an adversary attack, including on a miss. Closing or cancelling a pending result does neither. Player HP updates and HP-only rest recovery preserve externally maintained Hope, Stress, and armor fields in the vault. Special features remain readable Markdown references and are not automatically interpreted; quick adversaries without structured attacks can still use direct damage controls.

Attack drafts and final records are campaign-scoped, server-authoritative, and persistent. Application rejects stale participants, changed target stats, ended/restarted combat, and cross-session IDs. Retrying the same result does not repeat damage, spend Fear or armor twice, or duplicate timeline events. If PC vault synchronization fails after the result is committed, the dialog clearly reports that the attack was applied and offers **Retry character sync**; this remains available when reopening the saved record.

Timeline attacks link to immutable recorded rolls, names, decisions, and before/after values, even after combatants are removed. The timeline feed collapses during combat while quick capture remains visible. Rule lookups follow `~/Documents/Daggerheart_Library/CLAUDE.md` and `RULES-INDEX.md`; this first version follows the indexed core-book attack and armor rules rather than importing assumptions from another rules revision.

### Adversary and environment actions

Both library templates support structured lists of **Attack / Action / Reaction / Passive** entries, with a name, description, trigger, and editable Fear cost. New entries and adversary basic attacks default to **1 Fear**; **0** is valid for deliberately free features. This campaign workflow tracks activation costs as configured; set each entry's cost to the total Fear you intend to spend. Passives are reference-only and cannot spend Fear or be activated. The existing adversary basic attack remains separate, with its own editable Fear cost.

Configured attacks include an attack modifier, damage expression, damage type, and range. Adversary and environment attacks roll a d20 against a selected living player's Evasion, then roll damage on a hit. The DM previews the result and confirms any player armor use before applying. Other actions and reactions can have an optional target or be scene-wide; their effects and any required rolls are resolved at the table, not inferred from prose.

In combat, use an adversary's actions from its reference pane or the contextual attack popup, and environment actions from the expanded encounter environment card. **Apply action** atomically spends the current campaign's Fear, applies configured attack damage, and records the action in the timeline. Insufficient Fear blocks application without changing state. Cancelling a preview spends nothing. Saved drafts are invalidated by ending/restarting combat or relevant changes to their source/target. Duplicate application and character-sync retries do not spend Fear or apply damage twice.

**View action** reopens the immutable action, source, target, rolls, and before/after Fear even after its source is removed. Library edits do not change already prepared session snapshots; prepare a fresh copy to use changed actions. Free-form Markdown features remain available alongside structured entries. Rule references: core-book p.154 (Fear), p.194 (adversary features), and p.241 (environment features).

Basic adversary attacks use the same Apply-only Fear spending, insufficient-Fear check, and idempotent retry behavior. They spend Fear even on a miss because the action was taken. Player attacks do not spend GM Fear. Legacy basic attack templates without a stored cost default to 1; previously applied history is not retroactively charged.

Zero Fear costs are hidden on reference cards, in action/attack dialogs, and in newly recorded timeline entries. Cost inputs remain available in the template editors, including when set to 0.

Successfully applying an attack/action or recording a miss closes its dialog immediately, without a separate Done step. Failed application or pending character-sheet synchronization keeps the dialog open for recovery; successful synchronization closes it. Saved history remains available from the timeline and can be closed with the close button or Escape.

### Timeline notifications

New Run timeline entries show an **Added to timeline** toast with the actual entry text, including notes, scene activity, Fear changes, rests, and applied combat attacks/actions. Toasts remain visible when the timeline feed is collapsed. Historical entries on initial load, edits/deletions, failed writes, and repeated refreshes do not produce notices. The Run page also refreshes its timeline every five seconds while visible, and when returning to the tab, so entries added from Quill or another surface are picked up.

Notices use a polite live region without stealing keyboard focus. Up to three are displayed at once; additional notices queue and each gets six seconds on screen. Hovering or focusing the stack pauses dismissal, and each notice has a dismiss button. Leaving Run stops its refresh timer; notification timers are cleaned up with the layout.

### Campaign selection

The sidebar and settings page share a single campaign registry containing the campaign list and active campaign setting. Creating, activating, deleting, or renaming a campaign refreshes that shared registry, so the sidebar label and dropdown remain consistent with settings. Switching campaigns reloads the app to discard data from the previous campaign, including when switches happen in quick succession. With no active campaign, the dropdown stays available to select one or open Settings.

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
