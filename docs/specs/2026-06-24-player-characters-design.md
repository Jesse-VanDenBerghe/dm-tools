# Player Characters (PC) Entity Design

## Summary

Add `pc` as a first-class vault entity type so player characters integrate fully into all existing entity workflows (timeline tagging, wikilinks, entity picker, recap world step, AI context). Augment with a party roster panel in the sidebar and a compact reference strip in the Run phase.

Combat auto-population from the PC roster and system-specific field schemas are explicitly out of scope and deferred to follow-up designs.

---

## Data Model

### Vault entity type: `pc`

Files live at `{vaultSubPath}/world/characters/{name}.md`.

**Frontmatter fields:**

```yaml
---
slug: aria-sunforge
name: Aria Sunforge
player: Jesse
class: Fighter
level: 5
max_hp: 45
notes: "Has the Sunstone. Sworn enemy of the Shadow Council."
---
```

| Field   | Type   | Required | Notes                                    |
|---------|--------|----------|------------------------------------------|
| slug    | string | yes      | Lookup key, filename-derived             |
| name    | string | yes      | Display name                             |
| player  | string | no       | Real player's name                       |
| class   | string | no       | Class or archetype, system-agnostic      |
| level   | number | no       | Level or tier, system-agnostic           |
| max_hp  | number | no       | Maximum hit points                       |
| notes   | string | no       | Freeform DM notes, key facts, hooks      |

Markdown body is free-form. No system-specific fields (AC, Evasion, passive Perception, etc.) -- those are deferred to system-aware field schemas.

---

## Entity System Integration

`pc` plugs into all existing entity machinery with no new API routes.

### Registration

- Add `pc` to the entity type registry in `server/utils/entityTypes.ts` with type directory `characters`
- Add `pc: UserRound` to `ENTITY_TYPE_ICONS` in `types/entities.ts`
- Add a distinct color token for `pc` (blue/teal range to visually separate from NPC)

### CRUD

The generic `/world/[type]/` pages (index, new, `[slug]`) handle `pc` for free. The `typeFields` record in `pages/world/[type]/new.vue` and `pages/world/[type]/[slug].vue` needs a `pc` entry defining its fields. The `FieldDef` interface currently supports `text | select | tags` -- a `number` input type must be added to support `max_hp` and `level`.

### Entity picker + timeline tagging

`pc` appears in the entity type dropdown everywhere entities are selectable. DMs can tag PCs in timeline events ("Aria receives the Sunstone").

### RecapWorldStep

PCs referenced in the timeline surface in "Entities Referenced This Session" like any other entity type.

### Wikilinks

`[[aria-sunforge]]` resolves via the existing `GET /api/vault/resolve/[slug]` route.

---

## Party Roster Panel

### Sidebar

A "Party" section in `AppSidebar` above the world entity types. Renders all campaign PCs as a compact list: name + class per row. Clicking a row navigates to the entity page. Styled with `var(--accent)` 9px uppercase section label, open plain rows -- no card boxing. Reads from existing vault entity API.

### Run phase party strip

A collapsible compact bar at the top of the Run view (above the scene/timeline area). Each PC card shows name, class, and max HP. Tapping a PC opens the existing slide-over for full entity reference. Read-only -- no editing from here. Follows the same open, copper-themed aesthetic as the rest of the Run UI.

### AI context injection

When any AI generation runs (Quill world updates, content generation, session prep AI), the full party roster is injected into the system context: name, player, class, level, notes. This ensures Quill and content generators know who the party is.

---

## What is NOT in scope

- **Combat auto-add:** PCs auto-populating the combat tracker when combat starts. Noted for a follow-up session.
- **System-specific fields:** AC, Evasion, passive Perception, stress thresholds, etc. Deferred until campaign system selection (D&D 5e / Daggerheart / Generic) is built.
- **Live session HP tracking:** Current HP mirrored in the DB during a session. Deferred (Option C from design exploration).
- **Campaign system field:** Adding a `system` field to the campaign record. Acknowledged as needed but out of scope here.

---

## Open questions / follow-ups

1. Combat auto-add from PC roster (highest priority follow-up)
2. Campaign system selection driving system-specific PC field schemas
3. Whether `level` should be called `tier` for Daggerheart compatibility
