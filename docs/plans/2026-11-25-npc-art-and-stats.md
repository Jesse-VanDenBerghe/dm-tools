# NPCs: art, token, and a stat block in the same note

**Goal:** An NPC can have full art and a token cropped from it, like adversaries and PCs. An NPC that fights carries its stat block in its own note. Scenes and combat use the NPC directly, so there is no second "(Stat Block)" adversary note.

**Builds on:** `claude/token-images` (S1–S8 and the sidebar commit). It reuses `table_images` with an owner type per entity type, `TokenImageCrop`, `TableImageDrop`, the reveal (`table_reveals`, `RevealToggle`, `useArtReveal`), `TokenAvatar`/`useTokenImages`, `EncounterTemplateForm`, `EncounterStatBlock` and the scene encounter attachments.

## Decisions (defaults; change before S9 if wrong)

| Topic | Decision |
|---|---|
| NPC art | A new owner type `npc_token`, keyed by the NPC slug. The NPC page gets the same "Art" and "Token" sections. Deleting an NPC removes its art. |
| NPC stat block | Optional adversary fields (`ENCOUNTER_STAT_FIELDS` for adversaries, plus `actions`) in the NPC note's frontmatter. The NPC page shows "Add stat block" / "Edit stat block" with the adversary form, and shows the stat block when one exists. The NPC's own fields (`role`, `location`, `disposition`, …) are unchanged. |
| Field clash | Both NPCs and adversaries use `role`. For NPCs, `role` stays the story role. The combat role is stored as `combatRole` and read as the adversary `role` when the NPC is used as an adversary. |
| Fights or not | An NPC "fights" when its frontmatter has a valid stat block (`maxHp` and the other required adversary fields). Only those NPCs can be attached to a scene's adversaries. |
| Scene attachment | A scene adversary entry gets an optional `type: npc`. With no `type` it is an adversary, so existing scenes don't change. The scene's add search lists adversaries and NPCs that fight. |
| Combat link | Session references and combatants store the source entity type next to `source_slug` (`source_type`: `adversary` or `npc`, default `adversary`). `tokenImage` picks `npc_token` for NPC sources. Reveals accept `npc_token` and caption with the NPC's name. |
| Lists | The NPC index page shows token pictures, like the adversaries index. The Run screen's prepared list and the combat list already show avatars by source, so NPC sources show there too. |
| Migration | One-off vault edit, not app code: Kolbeinn the Black and Þorkell Half-Hand. Their stats move into the NPC notes (`role` → `combatRole`), the two scene entries point at the NPC slug with `type: npc`, and the two "(Stat Block)" notes are deleted. The NPC notes' prose "## Stat Block" sections are left as they are. The exact diff is shown to the DM before anything is written. |

**Out of scope:** stat blocks on other entity types (locations, factions), an in-app "merge into NPC" button, converting other campaigns' notes automatically, environments on NPCs.

## Stages

Each stage is one commit and leaves the app working.

### S9. NPC art + token
- Add `npc_token` to the table-image owner types, `tokenOwnerType`, the crop PATCH validator, `GET /api/table/images/tokens`, the reveal validator (reads the `npc` entity for the caption) and the entity delete route.
- `pages/world/[type]/[slug].vue`: the "Art" and "Token" sections for `npc` too.
- `pages/world/[type]/index.vue`: token avatars on the NPC list.
- **Verify:** unit tests for the validators with `npc_token`. In the browser (isolated instance), upload art to an NPC, crop it, reload, then show and hide it on the TV via the reveal API.

### S10. Stat block in the NPC note
- `utils/encounter.ts`: `npcStatBlock(data)` maps an NPC's frontmatter to adversary data (`combatRole` → `role`) or returns null when the stat block isn't valid. Unit tests.
- NPC page: "Add stat block" / "Edit stat block" with `EncounterTemplateForm` (adversary), saving into the NPC note's frontmatter (`role` saved as `combatRole`; the body is untouched). Show `EncounterStatBlock` when present. The slide-over shows it too.
- Scene encounter: `readSceneEncounterLinks` keeps an optional `type: 'npc'`. `encounterValidation` and `encounterRoster` read the NPC and use `npcStatBlock`. The scene panel's search includes NPCs that fight.
- Sessions DB: `source_type` on session references and combatants (default `adversary`). `tokenImage` uses `npc_token` for NPC sources. Reveal toggles on those rows send `npc_token`.
- **Verify:** unit tests: link parsing with and without `type`, roster from an NPC, `tokenImage` for an NPC source, old rows default to `adversary`. In the browser, add a stat block to an NPC, attach it to a scene, start combat from the Run screen, and see its token art on both screens. Show its art from the prepared list.

### S11. Migrate the two Norse Tryout notes (vault only)
- Write the planned edits to a diff, show it to the DM, and apply only on a yes. Then open both scenes on :3000 and check the NPCs show in the prepared list with their stat blocks.

## Risks
- **Existing sessions** with combatants from the old "(Stat Block)" slugs keep working from their stored snapshot, without art.
- **Hand edits to `role`:** an NPC note edited by hand with a combat `role` would overwrite the story role. The form saves `combatRole`, so this only bites hand edits.
- **Slug clash** between an NPC and an adversary of the same slug can't mix up art, because the owner type differs.
