# Combat battlemap: tokens on the map, combat from the map

**Goal:** During combat, the scene's combat image becomes a battlemap. Every combatant gets a token. The DM moves tokens on a map in the Run screen, and the player table view (`/table/[id]`) shows the same map with the tokens in the same places. Dragging a token onto an opposing token starts the existing attack flow; tapping a token opens its stat block.

**Builds on:** `cf51a7e` (table images + scene gallery, combat encounters merge). Reuses the combat image slot (`scene_combat`), the table ping (DB Proxy → `tableEvents` → SSE → refetch `state.get`), and the tracker's `attack {attackerId, targetId}` event that `run.vue` turns into the attack dialog.

## Decisions (defaults; change before S1 if wrong)

| Topic | Decision |
|---|---|
| The map | The active scene's combat image. No separate map upload. |
| When it shows | Combat active **and** the scene has a combat image. Otherwise the tracker stays a list and the table works as today. |
| Coordinates | Stored as fractions of the map (0..1, x and y), so the DM screen and the TV agree at any size. |
| Map fit | Both screens show the whole map (`contain`, letterboxed) inside a box with the image's aspect ratio. Tokens are positioned inside that box. |
| Token look | Round, with initials in the disc on both screens; the full label sits under the disc on the TV and shows as a tooltip on the DM map. PCs copper, adversaries red. Duplicate names get numbers (`Howe-Dead 2`), the same rule the tracker uses. |
| Defeated | Greyed out with a cross on both screens. Cannot be dragged or targeted. Down = HP 0, defined once in `isDown` (`utils/combatTarget.ts`). |
| Unplaced tokens | A tray beside the DM map. Combatants start in the tray; drag one onto the map to place it. |
| What players see | Map, tokens, labels, defeated state. No HP, Stress or stat blocks on the table. |
| Who moves tokens | The DM only (in-person group). No player devices. |
| Live updates | Positions are saved on drop, not while dragging, so the TV moves once per drop. |
| Input | Pointer events (mouse and touch), not HTML5 drag and drop. |
| Map vs list | A toggle in the combat tab: Map / List. Map mode shows the map above the unchanged list (the list holds End combat, add combatant and the reference panel); List mode shows the list only. |

**Out of scope:** grid, range bands or measuring, fog of war, token images, lighting, player-controlled tokens, environment tokens, multiple maps per scene.

## Stages

Each stage is one commit and leaves the app working.

### S1. Token position in the DB
- `server/utils/db.ts`: `ALTER TABLE combatants ADD COLUMN map_x REAL` and `map_y REAL` (nullable; null = in the tray), in the same try/catch style as the other combatant columns.
- Map `mapX` / `mapY` on `Combatant`.
- `setCombatantPosition(id, x, y)`: clamps to 0..1, or clears both with `null`. The `set` prefix pings the table through the existing Proxy.
- **Verify:** `db.spec.ts`: new combatants have null positions; set clamps; clear resets; deleting a combatant still works. `npm run test:run`.

### S2. Position API + table tokens
- `PUT /api/combat/combatants/[id]/position` with body `{ x, y }` (numbers) or `{ x: null, y: null }`. Validate types, 404 on an unknown combatant, and only allow combatants from the current campaign DB.
- `server/utils/tableTokens.ts`: pure `tableTokens(combatants)` → `[{ id, label, side: 'pc' | 'adversary', x, y, down }]`. Placed combatants only. Labels number duplicate names. No HP or Stress.
- `state.get.ts` adds `map: { image, tokens } | null`. It is non-null only when combat is active and the active scene has a combat image.
- Move the duplicate-name label rule from `RunCombatTracker.vue` into a shared util used by both.
- **Verify:** unit tests for `tableTokens` (labels, side, unplaced dropped, no stats leaked) and for the `map` null cases. curl: PUT a position, then GET state shows the token.

### S3. Tokens on the table view
- `pages/table/[id].vue`: when `map` is set, show the map in a centred box with the image's aspect ratio (read from the loaded image), using `contain`, with a token layer on top. Fear pips and countdowns stay where they are.
- Tokens are absolutely positioned at `x * 100% / y * 100%`, sized in `vw`, and move with a short transition. Reduced motion → no transition.
- When `map` goes back to null, return to the normal atmosphere image with the existing crossfade.
- **Verify in browser** on an isolated instance: start combat on a scene with a combat image, place tokens through the API, and see them on `/table/[id]` in the right spots at two window sizes.

### S4. DM map in the combat tab
- `components/CombatMap.vue`: the same aspect-ratio box and map, tokens from `combatants`, and a tray of unplaced tokens beside it.
- Pointer drag: drag from the tray or the map, drop on empty map → `PUT position`. Drop on the tray → clear the position. Drag stays inside the box.
- Map / List toggle in the combat tab, remembered per browser (localStorage, wrapped in try/catch). With no combat image, the Map button says "Add a combat image on the scene" and links to the scene page.
- **Verify in browser:** drag a token in the Run screen and watch it move on the table view in a second tab; tray → map → tray; touch-sized drag still works at tablet width.

### S5. Combat from the map
- Drop a token onto an opposing, standing token → emit the same `attack { attackerId, targetId }` as the tracker. Reuse the tracker's `canTarget` rule (opposite side, both standing). The dragged token goes back to where it started.
- Highlight valid targets while dragging (and dim invalid ones).
- Tap a token → select it; the existing reference panel shows its attacks and features.
- On the DM map only: thin HP and Stress bars under each token, and a selected ring (no turn order in Daggerheart).
- Defeated tokens: greyed with a cross on both screens; not draggable or targetable.
- **Verify in browser:** drag a PC onto an adversary → the attack dialog opens with that pair; apply damage → the bar drops; defeat → the cross shows on both screens. Dragging a PC onto a PC does nothing.

## Risks
- **Scene change mid-combat:** the active scene changing while combat is active sends every token back to the tray (the old fractions belong to the old map).
- **Aspect mismatch:** if either screen crops the map, tokens drift. Both screens must use the same aspect box with `contain`; S3 and S4 check this at two sizes.
- **Combat with no active scene:** there's no map, so it falls back to the list. This is expected; it's mentioned in the Map button's hint.
- **Move vs attack:** a drop on empty map moves the token, and a drop on a token attacks. A near miss lands as a move, which is easy to undo by dragging again.
- **Large map images:** shown as uploaded (no resize), the same as today's table images.
