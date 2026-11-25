# Token images: a cropped picture on every battlemap token

**Goal:** An adversary (and a PC) can have a token image. The DM uploads a picture on the entity page and picks the part that shows in the round token with a pan-and-zoom circle. Every token for that entity on the DM map and the TV then shows the picture instead of initials.

**Builds on:** the combat battlemap (`claude/combat-battlemap`, S1–S5). It reuses the table-image upload (`table_images`, `POST /api/table/images`, `TableImageDrop`), `tableTokens` (the TV token payload), the DM disc in `components/CombatMap.vue` and the TV disc in `pages/table/[id].vue`.

## Decisions (defaults; change before S1 if wrong)

| Topic | Decision |
|---|---|
| Who owns the image | The entity, not the combatant. Every "Heath-Whelp" token shows the same picture. Keyed by the entity slug. |
| Which entities | Adversaries and PCs. PCs already link by `pc_slug`, so they cost almost nothing extra. |
| Storage | The existing `table_images` table and image folder, with two new owner types: `adversary_token`, `pc_token`. One image per entity; uploading again replaces it. |
| Crop | The file is never cut. A crop `{ x, y, zoom, aspect }` is stored with the image: `x`, `y` = the circle's centre as fractions of the image, `zoom` = 1..4 (1 = the image's short side fills the circle), `aspect` = image width / height. |
| No crop saved | Show the image centred and filling the circle (`cover`). That is the same as the default crop, so it needs no stored values. |
| No image | Initials, as today. |
| Where to upload and crop | On the entity page (`/world/adversary/[slug]`, `/world/pc/[slug]`), under the existing fields, next to the upload area. Not in the Run screen. |
| Crop control | A square preview with a circle mask. Drag to pan (pointer events), a slider to zoom. A live preview at real token size. Saved on release, like token moves. |
| Combatant link | Combatants store `source_slug`: the adversary slug for reference-added adversaries, the PC slug for PCs. Hand-added combatants have none and keep initials. |
| Defeated | Picture greyed with the ✕ on top, as now. |
| What players see | The picture in the token. Still no HP, Stress or stat blocks. |

**Out of scope:** per-combatant images (two different pictures for "Goblin 1" and "Goblin 2"), image resizing or thumbnails, AI-generated portraits, token frames or borders per faction, images for hand-added combatants.

## Stages

Each stage is one commit and leaves the app working.

### S1. Link combatants to their entity, store the crop
- `server/utils/db.ts`: `ALTER TABLE combatants ADD COLUMN source_slug TEXT` and map `sourceSlug` on `Combatant`. Set it in `addReferenceCombatant` from `reference.sourceEntitySlug`, and to the PC slug where PC combatants are created (`combatRoster.ts`).
- `ALTER TABLE table_images ADD COLUMN crop_json TEXT` (nullable). `getTableImageCrop(type, ref)` / `setTableImageCrop(type, ref, crop | null)`. Uploading a new image clears the crop.
- Add `adversary_token` and `pc_token` to `TABLE_IMAGE_OWNER_TYPES`.
- **Verify:** `db.spec.ts`: reference-added adversaries get the entity slug, PCs get the PC slug, hand-added get null; crop round-trips and is cleared by a new upload.

### S2. Crop API + images in the token payloads
- `PATCH /api/table/images/crop` body `{ ownerType, ownerRef, crop: { x, y, zoom, aspect } | null }`. Pure validator (like `parsePositionBody`): `x`, `y` in 0..1, `zoom` in 1..4, `aspect` > 0, all finite; only the two token owner types. 404 when there is no image to crop.
- Pure `tokenImage(db, combatant)` → `{ url, crop } | null`: the `adversary_token` image for adversaries and the `pc_token` image for PCs, by `sourceSlug`.
- `tableTokens` adds `image` to each token (the TV payload; still no stats). `GET /api/combat` adds `tokenImages: { [combatantId]: { url, crop } }` for the DM map.
- **Verify:** unit tests for the validator, `tokenImage` (adversary, PC, no slug, no image) and that the TV payload has no new stat fields. curl: upload, PATCH a crop, GET table state shows it.

### S3. Upload and crop on the entity page
- `components/TokenImageCrop.vue`: shows the uploaded image in a square frame with a circle mask. Drag pans the circle (clamped so it stays on the image), a slider zooms 1..4, and a live preview shows the result at token size. The frame shows the whole image dimmed around the circle, so the DM can see what they can pan to. Deleting the adversary or PC entity also removes its token image (row and file). Saves the crop on pointer-up and slider release. Reads `aspect` from the loaded image.
- On `/world/adversary/[slug]` and `/world/pc/[slug]`: a `TableImageDrop` with `owner-type="adversary_token"` / `"pc_token"`, and the crop control under it once an image exists.
- Pure crop math in `utils/tokenCrop.ts`: clamping the centre for a given zoom and aspect, and pointer delta → new centre. Unit tests.
- **Verify in browser** (isolated instance): upload an image to an adversary, pan and zoom, reload, and the crop is kept.

### S4. Pictures on both screens
- Pure `cropToBackground(crop)` in `utils/tokenCrop.ts` → `{ backgroundSize, backgroundPosition }` in percentages, so it works at any disc size (52px on the DM map, vw on the TV). `null` crop → `cover` / `center`. Unit tests, including zoom 1 on the long axis (no division by zero).
- `CombatMap.vue` and `pages/table/[id].vue`: when a token has an image, the disc uses it as its background and drops the initials. The full label stays (title on the DM map, under the disc on the TV). Rings, bars, drag ghost and the defeated ✕ are unchanged; greyscale applies to the picture.
- **Verify in browser:** the same adversary shows the same cropped picture on both screens at two window sizes; a defeated one is greyed with the ✕; a hand-added adversary still shows initials; changing the crop on the entity page updates the TV after the next ping.

## Risks
- **Crop drift between screens:** both discs must use the one `cropToBackground` result. S4 checks both screens at two sizes.
- **Combatants added before S1** have no `source_slug`: existing adversary combatants are backfilled from the slug in their stat block (one idempotent `UPDATE` after the `ALTER`). Old PCs without `pc_slug` still show initials.
- **Large images:** shown as uploaded, scaled down in the disc, the same as today's table images. Many 5MB pictures in one combat could be slow on the TV; resizing is out of scope.
- **The TV doesn't refetch on a crop change** unless the crop write pings the table. `setTableImageCrop` uses the `set` prefix, so the existing Proxy pings it.
