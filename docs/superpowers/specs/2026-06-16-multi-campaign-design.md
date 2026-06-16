# Multi-Campaign Obsidian Vault Connection

## Goal

Support multiple campaigns within a single Obsidian vault, with a settings system to configure the vault path and per-campaign sub-paths. Each campaign gets its own vault folder and its own SQLite database for full isolation.

## Architecture

Two-tier database approach:
- **App database** (`app.db`): stores global settings (vault path) and campaign registry
- **Campaign databases** (`data/{slug}.db`): one per campaign, stores sessions, combat, timeline, situations, threads using the existing schema unchanged

A server middleware resolves the active campaign on every API request and provides the correct campaign DB and scoped VaultService via event context. The frontend gates on vault path being configured -- if not set, redirect to a setup page.

## Data Model

### App database (`app.db`)

**`settings`**
| Column | Type | Notes |
|--------|------|-------|
| key | TEXT PRIMARY KEY | e.g. `vault_path`, `active_campaign_id` |
| value | TEXT NOT NULL | |

**`campaigns`**
| Column | Type | Notes |
|--------|------|-------|
| id | INTEGER PRIMARY KEY | auto-increment |
| name | TEXT NOT NULL | display name, e.g. "Curse of Strahd" |
| slug | TEXT NOT NULL UNIQUE | URL-safe, e.g. "curse-of-strahd" |
| vault_sub_path | TEXT NOT NULL | folder inside vault, defaults to slug |
| created_at | TEXT NOT NULL | datetime default |

### Campaign databases (`data/{slug}.db`)

Identical to the existing `createDatabase` schema -- sessions, combatants, combat_state, timeline_events, situations, threads. No changes needed to the existing `Database` interface or `createDatabase` function.

### Effective vault path

`settings[vault_path] + '/' + campaign.vault_sub_path`

## App Database Interface

New file `server/utils/appDb.ts`:

```
interface AppDatabase {
  close(): void
  getSetting(key: string): string | undefined
  setSetting(key: string, value: string): void
  deleteSetting(key: string): void
  createCampaign(input: { name: string; slug: string; vaultSubPath: string }): Campaign
  getCampaign(id: number): Campaign | undefined
  getCampaignBySlug(slug: string): Campaign | undefined
  listCampaigns(): Campaign[]
  updateCampaign(id: number, updates: Partial<Pick<Campaign, 'name' | 'vaultSubPath'>>): void
  deleteCampaign(id: number): void
}
```

The existing `Database` interface and `createDatabase` function remain completely unchanged.

## Campaign DB Management

New file `server/utils/campaignDbManager.ts`:

Manages a cache of open campaign database connections. When the middleware resolves a campaign, it asks the manager for the DB connection. The manager lazily creates the `data/{slug}.db` file and opens it via the existing `createDatabase`. Connections are cached for the lifetime of the server process.

```
getCampaignDb(slug: string): Database   // returns cached or creates new
closeCampaignDb(slug: string): void     // closes and removes from cache
closeAll(): void                        // cleanup on shutdown
```

The `data/` directory is `.gitignored`. Campaign DB files are created on first access.

## Server Middleware

A Nitro server middleware (`server/middleware/campaign.ts`) runs before API routes. For every `/api/` request (except `/api/settings` and `/api/campaigns`):

1. Read `vault_path` from settings. If not set, return 412 with `{ error: 'vault_path_not_configured' }`.
2. Read `active_campaign_id` from settings. If not set, return 412 with `{ error: 'no_active_campaign' }`.
3. Look up the campaign by ID. If not found, return 412.
4. Attach to event context:
   - `event.context.campaign` (the campaign record)
   - `event.context.db` (the campaign's Database instance from the manager)
   - `event.context.vault` (a VaultService scoped to `vault_path/campaign.vault_sub_path`)

API routes read from `event.context` instead of importing singletons.

## API Routes

### Settings

- `GET /api/settings` -- returns all settings as `{ vault_path?: string, active_campaign_id?: string }`
- `PUT /api/settings` -- accepts `{ key, value }`, sets a setting. For `vault_path`, validates the directory exists on disk.

### Campaigns

- `GET /api/campaigns` -- list all campaigns
- `POST /api/campaigns` -- create campaign `{ name, slug?, vaultSubPath? }`. `slug` auto-generated from name if omitted. `vaultSubPath` defaults to `slug`. Sets `active_campaign_id` if first campaign.
- `GET /api/campaigns/:id` -- get single campaign
- `PUT /api/campaigns/:id` -- update campaign `{ name?, vaultSubPath? }`
- `DELETE /api/campaigns/:id` -- delete campaign, close its DB connection, delete its `.db` file
- `POST /api/campaigns/:id/activate` -- set as active campaign

### Modified existing routes

All vault API routes (`/api/vault/*`) switch from importing the vault singleton to using `event.context.vault`.

All session/combat/situation/thread/timeline routes switch from importing the db singleton to using `event.context.db`.

## Singleton Removal

- `server/utils/vaultInstance.ts` -- removed (replaced by middleware-provided vault)
- `server/utils/dbInstance.ts` -- removed (replaced by campaign DB manager)

## VaultService Changes

None. The class already accepts a `vaultPath` constructor argument. The middleware creates instances scoped to each campaign's effective path.

Lazy directory creation via `mkdir({ recursive: true })` in `writeEntity` handles new campaigns automatically.

## Frontend

### Settings page (`pages/settings.vue`)

- Input for vault path (absolute path on disk)
- "Save" validates the path exists and persists it
- Section listing campaigns with create/delete actions
- Create campaign form: name input, auto-generates slug from name
- Active campaign indicator, click to activate

### Setup gate (`middleware/setup.global.ts`)

A client-side route middleware checks if vault_path is configured (via a lightweight API call, cached). If not configured, redirects to `/settings`. The `/settings` route itself is exempt.

### Campaign switcher in sidebar

Below the "DM Tools" header, a dropdown showing the active campaign name. Selecting a different campaign calls `POST /api/campaigns/:id/activate` and refreshes the page.

### Session scoping

Sessions are inherently scoped -- the API reads from the active campaign's database, so only that campaign's sessions are returned.

## File Structure

```
server/
  utils/
    appDb.ts          -- NEW: app database (settings + campaigns)
    appDbInstance.ts   -- NEW: singleton app DB
    campaignDbManager.ts -- NEW: manages per-campaign DB connections
    db.ts             -- UNCHANGED
    vault.ts          -- UNCHANGED
    vaultInstance.ts   -- REMOVED
    dbInstance.ts      -- REMOVED
  middleware/
    campaign.ts       -- NEW: resolves active campaign context
  api/
    settings/
      index.get.ts    -- NEW
      index.put.ts    -- NEW
    campaigns/
      index.get.ts    -- NEW
      index.post.ts   -- NEW
      [id].get.ts     -- NEW
      [id].put.ts     -- NEW
      [id].delete.ts  -- NEW
      [id]/
        activate.post.ts -- NEW
    vault/            -- MODIFIED: use event.context.vault
    sessions/         -- MODIFIED: use event.context.db
    combat/           -- MODIFIED: use event.context.db
middleware/
  setup.global.ts     -- NEW: frontend setup gate
pages/
  settings.vue        -- NEW
components/
  AppSidebar.vue      -- MODIFIED: add campaign switcher
```

## Testing

- Unit tests for AppDatabase (settings CRUD, campaign CRUD)
- Unit tests for CampaignDbManager (create, cache, close)
- Existing db.spec.ts and vault.spec.ts remain unchanged
- Existing frontend tests remain unchanged

## Out of scope

- Campaign import/export
- Campaign templates
- Sharing campaigns between vaults
- Campaign-level settings (beyond vault_sub_path)
