# Adversary art: show the full picture to the players, make the token from it

**Goal:** An adversary (or PC) has one full art image. The DM can show that art to the players on the TV from the Run screen, as an overlay over the map, and the battlemap token is cropped from the same art.

**Builds on:** token images (`claude/token-images`, docs + S1–S4). That branch already keeps the full uploaded image (the crop never cuts the file), stores it as `adversary_token` / `pc_token` in `table_images`, and pings the TV on writes through the `set*` / `clear*` Proxy. This plan treats that upload as the art and adds the reveal.

## Decisions (defaults; change before S5 if wrong)

| Topic | Decision |
|---|---|
| One image | The upload is the art. The token is a crop of it. No second upload. The owner types keep their names (`adversary_token`, `pc_token`) to avoid a data migration; only the UI says "Art". |
| Entity page | An "Art" section shows the full image (whole picture, `contain`). Below it, "Token" with the existing crop control. The upload area replaces or removes the art. |
| Where to show it | The Run screen only. A "Show art" toggle in the combat reference panel for the selected combatant, and on each adversary in the Scene tab's prepared list. Shown only when that entity has art. |
| What is shown | One reveal per session at a time. Showing another replaces it. A "Showing: name · Hide" chip in the Run screen header is visible on every tab while a reveal is on. |
| TV look | An overlay over whatever is on screen (map or atmosphere image). A dimmed backdrop, the art large and whole (`contain`, about 80% of the screen), the entity's name as a caption under it. The map and tokens stay visible, dimmed, around it. Fear pips and countdowns stay on top. Fade in and out; no transition with reduced motion. |
| Caption | The entity's name from the vault (`Howe-Dead`), not the numbered combatant label. |
| Lifetime | The reveal stays until the DM hides it or shows another. It is cleared when the session finishes. |
| What players see | The art and its name. No stats. |

**Out of scope:** a gallery of several images per entity, timed reveals, showing art for hand-added combatants, showing NPC/location art (they could reuse this later), player devices.

## Stages

Each stage is one commit and leaves the app working.

### S5. Reveal state + API
- `server/utils/db.ts`: table `table_reveals (session_id INTEGER PRIMARY KEY, owner_type TEXT NOT NULL, owner_ref TEXT NOT NULL, label TEXT NOT NULL)`. `getTableReveal(sessionId)`, `setTableReveal(sessionId, { ownerType, ownerRef, label })`, `clearTableReveal(sessionId)` (the `set` and `clear` prefixes ping the TV). Finishing a session clears it.
- `POST /api/table/[id]/reveal` with body `{ ownerType, ownerRef }`. Pure validator: only `adversary_token` or `pc_token`, and `ownerRef` a non-empty string. Returns 404 when that entity has no art. The label is resolved server-side from the vault entity's name, falling back to the slug. `DELETE /api/table/[id]/reveal` hides it.
- `GET /api/table/[id]/state` adds `reveal: { url, label, ownerType, ownerRef } | null` (the slug isn't secret; clients compare owners, not URLs).
- **Verify:** unit tests for the validator, set/replace/clear, finish clears, the state's `reveal` shape (only `url`, `label`, `ownerType`, `ownerRef`), removing art clears a reveal of that owner. curl: show, state, replace, hide.

### S6. TV overlay
- `pages/table/[id].vue`: when `reveal` is set, an overlay layer above the map and atmosphere and below the fear pips and countdowns. A dimmed backdrop, the art whole (`object-fit: contain`, about 80vw × 80vh), and the caption under it. Fade in/out with `<Transition>`, and none with reduced motion. A failed image load hides the overlay instead of showing a broken box.
- **Verify in browser:** show with the map on and with only an atmosphere image; replace; hide; reload while shown; at two window sizes.

### S7. Run screen controls + entity page
- Entity page (`pages/world/[type]/[slug].vue`, adversary and PC): the section becomes "Art" with the full image shown whole, then "Token" with the crop control.
- Run screen:
  - A "Show art" / "Hide art" toggle in the combat reference panel for the selected combatant when it has art. Use `tokenImages` from `useCombat` for "has art", and `sourceSlug` (or `pcSlug`) for the owner ref.
  - The same toggle on each adversary row in the Scene tab's prepared adversaries list. Those rows have the entity slug.
  - The header chip "Showing: name · Hide" while a reveal is on. It reads the reveal from the table state the Run screen already has, or a small GET.
  - Lucide `Eye` / `EyeOff` icons, copper accent, no card boxes.
- **Verify in browser:** from the Run screen, show an adversary's art from the reference panel and then from the prepared list. The TV overlay shows, the chip appears, and Hide clears both. The token on the map still shows the cropped art.

## Risks
- **Caption mismatch:** the caption is the vault name. A renamed entity shows its new name, which is what's wanted.
- **Art removed while shown:** the state's `reveal` resolves the image on each request. With no image, the reveal reads as null and the overlay disappears.
- **Large images:** shown as uploaded, the same as today's table images.
