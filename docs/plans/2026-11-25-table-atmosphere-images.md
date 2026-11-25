# Table view: atmosphere images + countdown visibility

**Goal:** The player table view (`/table/[id]`) shows an atmosphere image that switches automatically with session, scene and combat state, in layout D (full-bleed image, Fear pips on the top edge, Fear-scaled red vignette, countdowns bottom-left). Countdowns get a per-countdown table visibility.

**Builds on:** `4b5890b` (event-driven table POC: DB Proxy → `tableEvents` → SSE → refetch `state.get`).

## Decisions (settled)

| Topic | Decision |
|---|---|
| Image priority | combat active + scene `combat_image` → scene `image` → session image → campaign default |
| Triggers | scene activate/deactivate, combat start/end, session start. No manual override. |
| Storage | Files in `data/images/{campaignSlug}/`, as-is (no resize). Never in the vault. |
| Link store | Campaign SQLite DB. Replacing an image deletes the old file. |
| Set images | Drop zone at each owner: scene page (image + combat image), Prep page (session), campaign page (default). |
| Layout | D. No party stats on the table. |
| Transition | ~1s crossfade. |
| Countdowns | `hidden` / `mystery` (pips, no name) / `shown`. Default `hidden`. One tap on the Run screen cycles it. |

**Out of scope:** location images, resize/WebP, manual push/pin, picking images from the vault.

## Stages

Each stage is one commit and leaves the app working.

### S1. Schema + DB methods
- `server/utils/db.ts`: table `table_images (owner_type TEXT, owner_ref TEXT, filename TEXT, PRIMARY KEY(owner_type, owner_ref))`. `owner_type` ∈ `scene`, `scene_combat`, `session`, `campaign` (`owner_ref` = scene slug, session id, or `default`).
- Methods: `getTableImage(type, ref)`, `setTableImage(type, ref, filename)` (returns the replaced filename so the caller can delete it), `clearTableImage(type, ref)`. The `set`/`clear` names trigger the table ping through the existing Proxy.
- `countdowns.table_visibility TEXT NOT NULL DEFAULT 'hidden'`. Map it on `Countdown` (`types/daggerheart.ts`, `TABLE_VISIBILITIES` const) and accept it in `updateCountdown`.
- **Verify:** `db.spec.ts` cases for set/replace/clear and the visibility default and update. `npm run test:run`.

### S2. Image upload / serve / delete API
- `POST /api/table/images`: multipart (`readMultipartFormData`), fields `ownerType`, `ownerRef`, `file`. Accept only `image/png|jpeg|webp`. Write to `data/images/{slug}/{uuid}.{ext}`, call `setTableImage`, unlink the replaced file.
- `GET /api/table/images/[file]`: stream the file. Reject names that are not `^[\w-]+\.(png|jpe?g|webp)$` (path traversal guard).
- `DELETE /api/table/images?ownerType&ownerRef`: clear the link and unlink the file.
- Respect `DATA_DIR` like `campaignDbManager`.
- **Verify:** curl upload → GET returns bytes → re-upload removes the old file from disk → DELETE clears it. Bad filename → 400.

### S3. Image resolver + table state
- `server/utils/tableImage.ts`: pure `resolveTableImage({ combatActive, sceneSlug, sessionId, lookup })` → filename | null, using the priority above.
- `state.get.ts`: add `image` (URL or null). Countdowns: drop `hidden`; for `mystery` send `label: null`. Remove `party`.
- **Verify:** unit test for each step of the resolver chain, including "combat active, scene has no combat image → scene image". curl state with seeded rows.

### S4. Table page, layout D
- `pages/table/[id].vue`: two stacked image layers with a 1s opacity crossfade on change (preload the new image first, so no flash). Fear pips on the top edge, vignette opacity = fear/12, countdowns bottom-left, mystery countdowns rendered as pips with a `?` sigil. `prefers-reduced-motion` → hard cut.
- **Verify:** in the browser: activate a scene → its image fades in. Start combat → combat image. End combat → back. Deactivate → session image, then campaign default.

### S5. DM drop zones
- `components/TableImageDrop.vue`: drop or click to upload, thumbnail, remove button. Props `ownerType`, `ownerRef`.
- Place it on `pages/world/scene/[slug].vue` (image + combat image), `pages/sessions/[id]/prep.vue` (session), and `pages/campaigns/[id].vue` (default). Follow the open copper treatment, no card boxes.
- **Verify:** upload at each owner, and the table updates live through SSE.

### S6. Countdown visibility control
- `components/RunAssistPanel.vue`: on each countdown, an icon button that cycles hidden → mystery → shown (Lucide `EyeOff` / `HelpCircle` / `Eye`), sending `updateCountdown({ tableVisibility })` through the existing assist flow.
- **Verify:** tapping cycles the state, and the table hides, anonymises or shows the countdown live.

## Risks
- Large PNGs (2–8 MB) on a slow LAN: the crossfade waits for the preload, so a slow load delays the switch rather than flashing.
- Wiping `data/` loses both the images and the links (accepted: vault stays clean).
