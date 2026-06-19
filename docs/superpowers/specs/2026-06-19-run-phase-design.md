# Run Phase Design

## Overview

The Run phase is the live-session view -- the DM's cockpit during play. Its core job is minimizing note-taking friction by turning entity interactions and story beats into one-tap timeline entries, while keeping scene reference material front and center.

This spec covers the Run page UI, the session timeline, the combat tracker, and two supporting systems: **scene beats** (prepared quick-actions with optional outcomes) and the **prep session flow** (a linear timeline of scenes, notes, and backups that feeds the Run phase).

## Layout

Two-column layout:

- **Left column (flex: 1):** Action area. Toggles between Scene view and Combat view via tabs.
- **Right column (320px fixed):** Timeline log. Always visible, chronological (newest at bottom), auto-scrolls.
- **Session clock:** Top-right corner of the topbar. Real-world elapsed time since entering Run phase.

## Scene View (Left Column, Default Tab)

### Active Scene State

When a scene is active, the left column shows:

1. **Scene header** -- centered, mirrors the entity detail page style. Scene name, type label (Combat Encounter, Exploration, Roleplay, etc.).
2. **Entity quick-action bar** -- compact row of buttons for all entities linked to the active scene (extracted from wikilinks in the scene body). Grouped by entity type, each button colored by entity type. Tapping opens a dropdown of type-specific actions (see Entity Actions below).
3. **Scene body** -- full rendered markdown content via `WikilinkBody`. Scrollable. This is the DM's reference material during play. Wikilinks are colored by entity type and tappable (opens slide-over for quick reference).
4. **Inline beats** -- prepared beats are injected into the scene body, anchored after section headers (h2/h3). Each beat is a tappable row with a checkbox. See Beats section below.
5. **Bottom bar** -- "Search entities..." button (opens vault-wide entity search) and "Deactivate Scene" button.

### Sceneless State

When no scene is active, the left column shows:

1. **Session flow** -- the prep timeline rendered in-place. Scenes that already ran are dimmed with checkmark and time range. The next scene in the flow is highlighted. Notes between scenes are visible. Backups shown with dashed treatment. Each scene has an "Activate" button.
2. **Entity search** -- vault-wide search bar.
3. **Recent entities** -- entities already interacted with this session, same quick-action buttons as scene view.

### Scene Activation / Deactivation

- **Activating** a scene creates a timeline event: "Activated: {scene name}".
- **Deactivating** a scene prompts for an outcome (see Scene Outcomes below), then creates a timeline event: "Closed: {scene name}" with the chosen outcome and duration.
- Only one scene can be active at a time.
- The active scene slug is stored on the `sessions` table (`active_scene_slug` column, nullable). Null means sceneless.

## Entity Actions

Tapping an entity button opens a dropdown of actions specific to that entity's type. Each action creates a timeline event with the entity linked.

**NPC actions:** Introduced, Gave Quest, Betrayed, Allied, Killed, Down (0 HP), Other...

**Location actions:** Visited, Explored, Departed, Other...

**Item actions:** Given, Found, Lost, Kept, Destroyed, Other...

**Lore actions:** Revealed, Mentioned, Other...

**Faction actions:** Encountered, Allied, Opposed, Other...

Each action optionally accepts a short note (detail text) before logging. "Other..." opens a freeform input.

## Beats

Beats are prepared quick-actions defined per scene, anchored to specific positions in the scene body. They exist at the **scene level** in the database (not session-scoped), so the same beats are available whenever a scene is used across sessions.

### Beat Types

**Simple beat:** A description and optional entity links. One tap logs it to the timeline and marks it as used (green checkmark, dimmed, strikethrough). Example: "Party arrives to find mercs in control."

**Outcome beat:** A description, optional entity links, and a list of predefined outcomes. Tapping expands it to show the outcome options. Selecting one logs that outcome to the timeline and marks the beat as resolved, showing the chosen outcome in green beneath the beat title. Example: "Negotiation outcome" with outcomes "Party traded the map", "Party refused -- combat", "Persuaded -- Vex reveals Ashen Court". Always includes a "+ Custom outcome..." option.

### Beat Positioning

Beats anchor to section headers in the scene's markdown body. Each beat stores a reference to which header it belongs to (the header text) and its sort order within that section. Beats at the top of the scene (before any header) use a special "top" anchor.

During rendering in Run, beats appear after their anchor header, before the section's body content. Multiple beats in the same section stack in order.

### Beat "Used" State

The beat definition is permanent (scene-level). The "used" state is session-scoped -- tracked in the database per session. When a beat is used in session A, it still appears unused in session B.

### Beat Editor

Accessed from the scene detail page. Two-panel layout:

- **Left panel:** Scene body rendered read-only with "+" insertion points after each section header. Existing beats shown inline with drag handle (reorder within section), edit button, and delete button. Beats with outcomes show their outcome list previewed below.
- **Right panel:** Beat edit form -- description input, entity search to link entities, and an optional outcomes list (add/remove/reorder). Below: scene outcomes section (see Scene Outcomes).

## Scene Outcomes

Scene outcomes are predefined results for when a scene is deactivated. Defined during prep alongside beats. Each outcome has a title and an optional description.

When the DM hits "Deactivate Scene", they see the prepared outcomes as selectable cards, plus a freeform text area for custom outcomes. Selecting one (or writing a custom one) creates the closing timeline event.

Outcomes are scene-level (reusable across sessions), stored in the same database tables as beats.

## Timeline (Right Column)

A chronological log of everything that happened during the session. Newest events at the bottom, auto-scrolls to keep the latest visible.

### Event Types

| Event Type | Source | Visual |
|---|---|---|
| Scene activated | Activating a scene | Copper, play icon |
| Scene closed | Deactivating with outcome | Muted, stop icon, outcome text + duration |
| Entity action | Tapping entity quick-action | Entity name colored by type, action verb, optional detail |
| Beat | Tapping a beat | Beat text, beat label if from a prepared beat |
| Beat outcome | Selecting a beat outcome | Beat text + chosen outcome |
| Free note | Typing in the note input | Italic, muted color |
| Combat started | Starting combat | Red, sword icon |
| Combat ended | Ending combat | Green, checkmark, round count |
| Combatant down | Auto: combatant hits 0 HP | Entity name + "Down (0 HP)", "auto" label |

### Free Note Input

Pinned at the bottom of the timeline column. Text input + "Add" button. Creates a freeform timeline event with no entity link.

### Timestamps

Each event shows the time (HH:MM format) on the left. Derived from `created_at` on the `timeline_events` table.

## Combat Tracker (Left Column, Combat Tab)

Toggled via the Scene/Combat tabs. The scene tab remains accessible during combat for reference and entity quick-actions.

### Combat State

- **Round counter** with "Next Turn" button that advances through initiative order, wrapping to the next round.
- **"End Combat" button** that closes combat and logs a timeline event with the round count.
- **Initiative list** sorted descending by initiative value.

### Combatant Display

Each combatant row shows:

- **Initiative value** (left)
- **Name** -- players marked with a "Player" badge. NPC names colored by entity type when linked to a vault entity.
- **Conditions** as small colored tags (Prone, Concentrating, Unconscious, Frightened, etc.)
- **HP bar** with current/max text. Bar color: green (> 50%), copper (25-50%), red (< 25% or 0).
- **Three-dot menu** (enemies/NPCs): edit HP, add/remove condition, mark as dead, remove from combat.
- **Current turn** highlighted with copper border and "current" indicator.
- **Dead/down combatants** dimmed with strikethrough but remain in the list (can be healed/revived).

### Auto-logged Timeline Events

The combat tracker automatically creates timeline events for:

- Combat started
- A combatant reaching 0 HP (with "auto" label in the timeline)
- Combat ended (with round count)

The DM can still manually add free notes during combat for key moments (clutch spells, dramatic betrayals, etc.).

### Adding Combatants

"+ Add Combatant" button at the bottom of the initiative list. Form fields: name, initiative, max HP, current HP, is player checkbox. For NPCs linked to vault entities, the name search could auto-fill from the active scene's entities.

## Prep Session Flow (Prep Phase Enhancement)

The existing prep page's target/backup scene lists are replaced by a **linear session flow** -- a free-form ordered list of blocks.

### Block Types

**Scene block:** A pulled scene (target or backup is now implicit by context rather than an explicit role). Shows scene name, type, beat count, outcome count, and a short description. Tapping navigates to the scene detail / beat editor. Copper border, solid dot on the timeline connector.

**Note block:** Freeform text. Transition notes, pacing reminders, DM thoughts. Copper left-border accent, diamond marker on the connector.

**Backup block:** A contingency scene. Shows scene name and a short reason ("if party ignores tunnels"). Dashed border, hollow dot. Visually secondary.

### Interaction

- **"+" between every block.** Clicking opens a type picker (Scene / Note / Backup). Scene/Backup opens the scene browser. Note opens an inline text editor.
- **Drag handles** on every block for reordering.
- **Delete** on each block.
- **Edit** on note blocks (inline text editing).

### Run Phase Integration

During the Run phase's sceneless state, the session flow renders in the left column. Already-ran scenes are dimmed with completion info. The "next" scene is highlighted. Notes between scenes are visible for context. Backups remain accessible.

## Database Changes

### New Tables (campaign-scoped)

**`scene_beats`** -- beat definitions per scene (scene-level, not session-scoped):
- `id` INTEGER PRIMARY KEY
- `scene_slug` TEXT NOT NULL -- references vault scene
- `description` TEXT NOT NULL
- `anchor_header` TEXT -- null = top of scene, otherwise the header text
- `sort_order` INTEGER NOT NULL DEFAULT 0
- `created_at` TEXT DEFAULT datetime('now')

**`scene_beat_entities`** -- entity links for beats:
- `beat_id` INTEGER REFERENCES scene_beats(id) ON DELETE CASCADE
- `entity_ref` TEXT NOT NULL -- entity slug
- PRIMARY KEY (beat_id, entity_ref)

**`scene_beat_outcomes`** -- predefined outcomes for outcome-type beats:
- `id` INTEGER PRIMARY KEY
- `beat_id` INTEGER REFERENCES scene_beats(id) ON DELETE CASCADE
- `description` TEXT NOT NULL
- `sort_order` INTEGER NOT NULL DEFAULT 0

**`scene_outcomes`** -- predefined outcomes for scene deactivation:
- `id` INTEGER PRIMARY KEY
- `scene_slug` TEXT NOT NULL
- `title` TEXT NOT NULL
- `description` TEXT
- `sort_order` INTEGER NOT NULL DEFAULT 0

**`session_beat_usage`** -- tracks which beats were used in which session:
- `session_id` INTEGER REFERENCES sessions(id) ON DELETE CASCADE
- `beat_id` INTEGER REFERENCES scene_beats(id) ON DELETE CASCADE
- `outcome_id` INTEGER -- null for simple beats, references scene_beat_outcomes(id) for outcome beats
- `custom_outcome` TEXT -- for custom outcomes typed by the DM
- `used_at` TEXT DEFAULT datetime('now')
- PRIMARY KEY (session_id, beat_id)

**`session_flow_blocks`** -- the prep timeline blocks:
- `id` INTEGER PRIMARY KEY
- `session_id` INTEGER REFERENCES sessions(id) ON DELETE CASCADE
- `block_type` TEXT NOT NULL -- 'scene' | 'note' | 'backup'
- `scene_slug` TEXT -- for scene/backup blocks
- `content` TEXT -- for note blocks
- `sort_order` INTEGER NOT NULL DEFAULT 0

### Changes to Existing Tables

**`sessions`** -- add `active_scene_slug TEXT` column (nullable). Null = sceneless. Set on activate, cleared on deactivate.

**`session_scenes`** -- the `role` column becomes less relevant since target/backup is now implicit in the flow block type. Keep for backwards compatibility but the session flow blocks are the source of truth for ordering and role.

**`timeline_events`** -- the existing `event_type` and `content` fields are sufficient. New event types to support:
- `scene_activated`, `scene_closed` (with outcome in content)
- `beat`, `beat_outcome`
- `combat_started`, `combat_ended`, `combatant_down`
- `entity_action` (existing pattern)
- `free_note` (existing pattern)

The `entity_ref` field supports entity-linked events. For beat events, add an optional `beat_id` column to link back to the beat definition (nullable, INTEGER).

### New API Routes

**Scene beats:**
- `GET /api/vault/scene/:slug/beats` -- list beats for a scene
- `POST /api/vault/scene/:slug/beats` -- create a beat
- `PUT /api/vault/scene/:slug/beats/:id` -- update a beat
- `DELETE /api/vault/scene/:slug/beats/:id` -- delete a beat

**Scene beat outcomes:**
- `GET /api/vault/scene/:slug/beats/:id/outcomes` -- list outcomes for a beat
- `POST /api/vault/scene/:slug/beats/:id/outcomes` -- add an outcome
- `PUT /api/vault/scene/:slug/beats/:id/outcomes/:oid` -- update
- `DELETE /api/vault/scene/:slug/beats/:id/outcomes/:oid` -- delete

**Scene outcomes:**
- `GET /api/vault/scene/:slug/outcomes` -- list deactivation outcomes
- `POST /api/vault/scene/:slug/outcomes` -- add
- `PUT /api/vault/scene/:slug/outcomes/:id` -- update
- `DELETE /api/vault/scene/:slug/outcomes/:id` -- delete

**Session beat usage:**
- `GET /api/sessions/:id/beat-usage` -- get used beats for session
- `POST /api/sessions/:id/beat-usage` -- mark a beat as used (with optional outcome)

**Session flow:**
- `GET /api/sessions/:id/flow` -- get flow blocks
- `POST /api/sessions/:id/flow` -- add a flow block
- `PUT /api/sessions/:id/flow/:blockId` -- update (content, sort_order)
- `DELETE /api/sessions/:id/flow/:blockId` -- remove
- `PUT /api/sessions/:id/flow/reorder` -- bulk reorder

**Active scene:**
- `POST /api/sessions/:id/activate-scene` -- activate a scene (creates timeline event)
- `POST /api/sessions/:id/deactivate-scene` -- deactivate with outcome (creates timeline event)
- `GET /api/sessions/:id/active-scene` -- get currently active scene (if any)

### New Components

- `RunSceneView.vue` -- active scene display with body, entity bar, inline beats
- `RunScenelessView.vue` -- session flow + recent entities + search
- `RunTimeline.vue` -- timeline event list + free note input
- `RunCombatTracker.vue` -- initiative list, round tracking, combatant management
- `EntityActionMenu.vue` -- type-specific action dropdown for entity buttons
- `InlineBeat.vue` -- beat row (simple and outcome variants)
- `SceneDeactivateDialog.vue` -- outcome selection when closing a scene
- `BeatEditor.vue` -- two-panel beat authoring view
- `SessionFlowBuilder.vue` -- free-form block timeline for prep

### New Composables

- `useTimeline(sessionId)` -- fetch, add, auto-scroll timeline events
- `useCombat(sessionId)` -- combat state, combatants, turn advancement, auto-logging
- `useActiveScene(sessionId)` -- active scene state, activate/deactivate with timeline integration
- `useBeats(sceneSlug, sessionId?)` -- beat definitions + session usage state
- `useSessionFlow(sessionId)` -- flow block CRUD + reordering

## Scope Boundaries

**In scope:**
- Run page UI (scene view, sceneless view, combat tracker, timeline)
- Beat system (definition, positioning, usage tracking, outcomes)
- Scene outcomes (deactivation flow)
- Prep session flow builder (replaces target/backup lists)
- Session clock (elapsed real-world time)
- Entity quick-actions with type-specific action menus

**Out of scope (future):**
- In-game time tracking
- Dice roller
- AI-assisted recap generation from timeline
- Session summary / export
- Recap phase implementation
