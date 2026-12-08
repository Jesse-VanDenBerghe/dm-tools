import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'
import { ENTITY_TYPES } from '../server/utils/entityTypes'
import { summarizeEntity, type EntityRow } from '../server/utils/entityContext'
import { validateProposalChanges } from '../server/utils/proposalValidation'
import { ADVERSARY_ROLES, ATTACK_RANGES } from '../types/daggerheart'
import { ENCOUNTER_ACTION_TYPES, FEATURE_EVENTS, FEATURE_STEP_KINDS } from '../types/encounterActions'

const BASE_URL = process.env.NUXT_BASE_URL || 'http://localhost:3000'
const entityTypeSchema = z.enum(ENTITY_TYPES)

async function apiGet(path: string) {
  const res = await fetch(`${BASE_URL}${path}`)
  if (!res.ok) throw new Error(`API error ${res.status}: ${await res.text()}`)
  return res.json()
}

async function apiPost(path: string, body: unknown) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Quill-Tool': '1' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`API error ${res.status}: ${await res.text()}`)
  return res.json()
}

async function apiPut(path: string, body: unknown) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', 'X-Quill-Tool': '1' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`API error ${res.status}: ${await res.text()}`)
  return res.json()
}

async function apiDelete(path: string) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'DELETE',
    headers: { 'X-Quill-Tool': '1' },
  })
  if (!res.ok) throw new Error(`API error ${res.status}: ${await res.text()}`)
  return res.json()
}

// Short rows for search and list (whole entries with bodies ran to 40-50 KB); read_entity has the detail.
function summaries(rows: Array<Partial<EntityRow> & { slug: string }>, limit: number) {
  const list = rows.slice(0, limit).map(summarizeEntity)
  return rows.length > limit ? { results: list, note: `${rows.length - limit} more not shown; narrow the query or filter by type.` } : list
}

const server = new McpServer({
  name: 'dm-tools',
  version: '1.0.0',
})

server.tool(
  'read_entity',
  'Read a single entity from the vault (frontmatter + body), plus 1-hop summaries of linked entities and backlink snippets from entries that reference it.',
  {
    entityType: entityTypeSchema,
    slug: z.string().describe('The entity slug (URL-safe identifier from frontmatter, not the filename)'),
    includeLinks: z.boolean().optional().default(true).describe('Include 1-hop linked entity summaries and backlink snippets (default true)'),
  },
  async ({ entityType, slug, includeLinks }) => {
    const query = includeLinks ? '?includeContext=1' : ''
    const { obsidianUri: _obsidianUri, ...payload } = await apiGet(`/api/vault/${entityType}/${slug}${query}`) as Record<string, unknown>
    return { content: [{ type: 'text' as const, text: JSON.stringify(payload) }] }
  },
)

server.tool(
  'search_entities',
  'Search vault entities by name, tags and body text. Returns short summaries (type, slug, name, kind, status, tags, summary); use read_entity for the full entry.',
  {
    query: z.string().describe('Words to find in entity names, tags or text'),
  },
  async ({ query }) => {
    const results = await apiGet(`/api/vault/search?q=${encodeURIComponent(query)}`) as EntityRow[]
    return { content: [{ type: 'text' as const, text: JSON.stringify(summaries(results, 30), null, 2) }] }
  },
)

server.tool(
  'list_entities',
  'List vault entities as short summaries (type, slug, name, kind, status, tags, summary), optionally of one type; use read_entity for the full entry.',
  {
    entityType: entityTypeSchema.optional()
      .describe('Filter by entity type. Omit to list all types.'),
  },
  async ({ entityType }) => {
    const query = entityType ? `?type=${entityType}` : ''
    const results = await apiGet(`/api/vault/entities${query}`) as EntityRow[]
    return { content: [{ type: 'text' as const, text: JSON.stringify(summaries(results, 200), null, 2) }] }
  },
)

function apiErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error)
  try {
    return (JSON.parse(raw.replace(/^API error \d+: /, '')) as { statusMessage?: string }).statusMessage ?? raw
  } catch {
    return raw
  }
}

const changeValueSchema = z.union([
  z.string(),
  z.number(),
  z.boolean(),
  z.null(),
  z.array(z.unknown()),
  z.record(z.string(), z.unknown()),
])

server.tool(
  'propose_entity_update',
  'Propose changes to an entity for the DM to review. Must include at least one { field, old, new } change in changes (unless attachImage is provided). For new entities, set all old values to null. Use attachImage to associate an uploaded image with the entity. For adversary or NPC stat blocks and their features, use propose_stat_block instead.',
  {
    entityType: entityTypeSchema,
    slug: z.string().describe('Entity slug (URL-safe identifier, e.g. "goblin-king" for an entity named "Goblin King")'),
    changes: z.array(z.object({
      field: z.string().describe('Frontmatter field name, or "body" for the markdown body'),
      old: changeValueSchema.describe('Current value (null for new fields/entities)'),
      new: changeValueSchema.describe('Proposed new value'),
    })),
    reasoning: z.string().describe('Brief explanation of why these changes make sense'),
    attachImage: z.object({
      sourceId: z.string().describe('Upload UUID from the attached image'),
      filename: z.string().describe('Desired filename in the vault (e.g. map.png)'),
    }).optional().describe('Attach an uploaded image to this entity'),
  },
  async ({ entityType, slug, changes, reasoning, attachImage }) => {
    try {
      const validated = validateProposalChanges(changes, Boolean(attachImage))
      const proposal = await apiPost('/api/ai/proposals', {
        entityType,
        slug,
        changes: JSON.stringify(validated),
        reasoning,
        attachImage: attachImage ? JSON.stringify(attachImage) : undefined,
      })
      return {
        content: [{
          type: 'text' as const,
          text: `Proposal #${proposal.id} created for ${entityType}/${slug}. The DM will review your changes in the UI.`,
        }],
      }
    } catch (error) {
      return { content: [{ type: 'text' as const, text: `Not proposed: ${apiErrorMessage(error)}` }], isError: true }
    }
  },
)

server.tool(
  'propose_pc',
  'Propose a new player character with all Daggerheart stats for DM review. All stat fields are required.',
  {
    name: z.string().describe('Character name'),
    slug: z.string().describe('URL-safe identifier (e.g. "khari-nix")'),
    player: z.string().describe('Real player name'),
    heritage: z.string().describe('Heritage (e.g. Goblin, Giant, Firbolg)'),
    community: z.string().describe('Community (e.g. Orderborne, Wanderborne, Ridgeborne)'),
    class: z.string().describe('Class (e.g. Guardian, Brawler, Seraph, Sorcerer)'),
    subclass: z.string().describe('Subclass (e.g. Stalwart, Martial Artist, Vengeance)'),
    level: z.number().describe('Character level'),
    evasion: z.number().describe('Evasion score (difficulty to hit)'),
    armor_score: z.number().describe('Armor score (damage reduction)'),
    armor_slots: z.number().describe('Number of armor slots'),
    max_hp: z.number().describe('Maximum hit points'),
    max_stress: z.number().describe('Maximum stress'),
    threshold_major: z.number().describe('Major damage threshold'),
    threshold_severe: z.number().describe('Severe damage threshold'),
    max_hope: z.number().describe('Maximum hope'),
    proficiency: z.number().describe('Proficiency bonus'),
    agility: z.number().describe('Agility modifier'),
    strength: z.number().describe('Strength modifier'),
    finesse: z.number().describe('Finesse modifier'),
    instinct: z.number().describe('Instinct modifier'),
    presence: z.number().describe('Presence modifier'),
    knowledge: z.number().describe('Knowledge modifier'),
    body: z.string().optional().describe('Markdown body (background, notes, etc.)'),
    reasoning: z.string().describe('Brief explanation of why these values were chosen'),
  },
  async ({ slug, body, reasoning, ...data }) => {
    const fields = { ...data, slug }
    const changes = Object.entries(fields).map(([field, value]) => ({
      field,
      old: null,
      new: value,
    }))
    if (body) {
      changes.push({ field: 'body', old: null, new: body })
    }
    const proposal = await apiPost('/api/ai/proposals', {
      entityType: 'pc',
      slug,
      changes: JSON.stringify(changes),
      reasoning,
    })
    return {
      content: [{
        type: 'text' as const,
        text: `Proposal #${(proposal as { id: number }).id} created for PC "${data.name}". The DM will review in the UI.`,
      }],
    }
  },
)

// ---- Stat blocks ----

const FEATURE_FORMAT = `Structured features (frontmatter "actions"), each an object:
- id: lower-case slug, unique, not "standard" (the basic attack comes from the attack* fields)
- name, type (${ENCOUNTER_ACTION_TYPES.join(' | ')}), fearCost (0-12, default 1; use 0 for passives and free reactions), description (rules text), trigger (plain-text cue, '' if none)
- attacks also need modifier (int), damage (dice like "1d10+3"), damageType (physical | magic); range optional
Optional automation (omit what the feature doesn't need):
- when: [{ on: ${FEATURE_EVENTS.join(' | ')}, who?: self | ally | enemy | any, if?: predicate }] - offers the feature when that happens
- if: predicate each target should meet; cost: { stress?, hp? } paid by this creature; uses: { max: 1-20, per: "combat" }
- targets: { pick: none | one | many | all, side?: pc | adversary | any, count?, range? }
- check: { trait: "Agility", difficulty? } - a reaction roll per target; branch with onSuccess / onFail
- steps: list of { do: ... } (max depth 5, 30 steps), kinds: ${FEATURE_STEP_KINDS.join(', ')}
  damage { who?: source|targets, amount: number|dice, type? } · mark|clear { what: hp|stress|armor, who, amount? } · fear { amount }
  condition { who?, add?|remove?: "Vulnerable" } · summon { slug: adversary slug, count } · spotlight { who? } · defeat { who }
  if { test: predicate, then: [...], else?: [...] } · onHit|onMiss|onSuccess|onFail { then: [...] }
  choose { prompt, options: [{ label, then: [...] }] } · ask { prompt } (a reminder for the DM) · note { text } · stop (cancels the attack that triggered it; with when on attack.declared)
Predicates are fact strings or { not } / { and: [] } / { or: [] }. Facts: target:pc, target:adversary, target:condition:<name>, target:hp:half, target:hp:marked, target:down, target:stress:full, the same with source:, and event:severity:minor|major|severe.
Only automate what the printed text says; leave judgement calls as an ask step or plain description.`

server.tool(
  'propose_stat_block',
  `Propose a Daggerheart stat block for DM review: a new or updated adversary, or the combat stats of an existing NPC (kind "npc"). Checked when you call it; on an error, fix the named field and call again. Read an existing adversary with read_entity first to match the campaign's style.\n\n${FEATURE_FORMAT}`,
  {
    kind: z.enum(['adversary', 'npc']).describe('"adversary" for a stat block entity (also beasts, mounts, allies), "npc" to give an existing NPC combat stats'),
    slug: z.string().describe('Entity slug, e.g. "heath-wolf"; for kind "npc" the existing NPC\'s slug'),
    name: z.string().describe('Display name (ignored for an existing NPC)'),
    tier: z.number().int().min(1).max(4),
    role: z.enum(ADVERSARY_ROLES).describe('Adversary role (stored as combatRole on NPCs)'),
    difficulty: z.number().int().min(0),
    maxHp: z.number().int().min(0),
    maxStress: z.number().int().min(0),
    thresholdMajor: z.number().int().min(0),
    thresholdSevere: z.number().int().min(0).describe('At least thresholdMajor'),
    attackModifier: z.number().int().min(-100).max(100),
    attackName: z.string(),
    attackRange: z.enum(ATTACK_RANGES),
    attackDamage: z.string().describe('Dice expression, e.g. "1d8+2"'),
    attackDamageType: z.enum(['physical', 'magic']),
    attackFearCost: z.number().int().min(0).max(12).optional().describe('Fear to use the basic attack; default 1'),
    motivesTactics: z.string(),
    experiences: z.string().describe('e.g. "Tracking +2, Ambush +3"'),
    tags: z.array(z.string()).optional(),
    status: z.string().optional(),
    actions: z.array(z.record(z.string(), z.unknown())).optional().describe('Structured features; see the tool description for the format'),
    body: z.string().optional().describe('Adversaries only: markdown description shown with the stat block (NPC story text is left alone)'),
    reasoning: z.string().describe('Brief explanation, citing the source text where there is one'),
  },
  async ({ kind, slug, name, role, body, reasoning, ...stats }) => {
    let existing: { data: Record<string, unknown>; body?: string } | null = null
    try { existing = await apiGet(`/api/vault/${kind}/${slug}`) } catch { /* new entity */ }
    if (kind === 'npc' && !existing) {
      return { content: [{ type: 'text' as const, text: `No NPC "${slug}" exists. Create the NPC first, or use kind "adversary".` }], isError: true }
    }
    const fields: Record<string, unknown> = { ...stats, [kind === 'npc' ? 'combatRole' : 'role']: role }
    if (!existing) fields.name = name
    for (const key of Object.keys(fields)) if (fields[key] === undefined) delete fields[key]
    const changes = Object.entries(fields).map(([field, value]) => ({ field, old: existing?.data[field] ?? null, new: value }))
    if (body !== undefined && kind === 'adversary') changes.push({ field: 'body', old: existing?.body ?? null, new: body })
    try {
      const proposal = await apiPost('/api/ai/proposals', { entityType: kind, slug, changes: JSON.stringify(changes), reasoning })
      return { content: [{ type: 'text' as const, text: `Proposal #${(proposal as { id: number }).id} created for the ${kind} stat block "${existing?.data.name ?? name}". The DM will review it in the UI.` }] }
    } catch (error) {
      // keep only the server's message (the error body also carries a stack trace)
      return { content: [{ type: 'text' as const, text: `Not proposed: ${apiErrorMessage(error)}` }], isError: true }
    }
  },
)

// ---- Session tools ----

server.tool(
  'list_sessions',
  'List all sessions for the active campaign',
  {},
  async () => {
    const sessions = await apiGet('/api/sessions')
    return { content: [{ type: 'text' as const, text: JSON.stringify(sessions, null, 2) }] }
  },
)

server.tool(
  'create_session',
  'Create a new session',
  {
    vaultSessionSlug: z.string().describe('Slug for the session (e.g. "session-5")'),
  },
  async ({ vaultSessionSlug }) => {
    const session = await apiPost('/api/sessions', { vaultSessionSlug })
    return { content: [{ type: 'text' as const, text: JSON.stringify(session, null, 2) }] }
  },
)

server.tool(
  'update_session_phase',
  'Move a session to a different phase (prep, run, or recap)',
  {
    sessionId: z.number().describe('Session ID'),
    phase: z.enum(['prep', 'run', 'recap']).describe('Target phase'),
  },
  async ({ sessionId, phase }) => {
    const session = await apiPut(`/api/sessions/${sessionId}`, { phase })
    return { content: [{ type: 'text' as const, text: JSON.stringify(session, null, 2) }] }
  },
)

// ---- Session scene tools ----

server.tool(
  'list_session_scenes',
  'List all scenes pulled into a session (with role, annotation, sort order)',
  {
    sessionId: z.number().describe('Session ID'),
  },
  async ({ sessionId }) => {
    const scenes = await apiGet(`/api/sessions/${sessionId}/scenes`)
    return { content: [{ type: 'text' as const, text: JSON.stringify(scenes, null, 2) }] }
  },
)

server.tool(
  'pull_scene',
  'Pull a vault scene into a session as target or backup',
  {
    sessionId: z.number().describe('Session ID'),
    sceneSlug: z.string().describe('Scene slug from the vault'),
    role: z.enum(['target', 'backup']).default('target').describe('Scene role in the session'),
  },
  async ({ sessionId, sceneSlug, role }) => {
    const result = await apiPost(`/api/sessions/${sessionId}/scenes`, { sceneSlug, role })
    return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] }
  },
)

server.tool(
  'update_session_scene',
  'Update a scene\'s role, annotation, or sort order within a session',
  {
    sessionId: z.number().describe('Session ID'),
    sceneSlug: z.string().describe('Scene slug'),
    role: z.enum(['target', 'backup']).optional().describe('New role'),
    annotation: z.string().optional().describe('Session-specific DM note'),
    sortOrder: z.number().optional().describe('Display order'),
  },
  async ({ sessionId, sceneSlug, ...updates }) => {
    const result = await apiPut(`/api/sessions/${sessionId}/scenes/${sceneSlug}`, updates)
    return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] }
  },
)

server.tool(
  'remove_session_scene',
  'Remove a scene from a session (reverts its status to prepared)',
  {
    sessionId: z.number().describe('Session ID'),
    sceneSlug: z.string().describe('Scene slug to remove'),
  },
  async ({ sessionId, sceneSlug }) => {
    const result = await apiDelete(`/api/sessions/${sessionId}/scenes/${sceneSlug}`)
    return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] }
  },
)

server.tool(
  'get_session_suggestions',
  'Get smart suggestions: scenes linked to open threads not yet in this session, plus unused scenes from the previous session',
  {
    sessionId: z.number().describe('Session ID'),
  },
  async ({ sessionId }) => {
    const suggestions = await apiGet(`/api/sessions/${sessionId}/suggestions`)
    return { content: [{ type: 'text' as const, text: JSON.stringify(suggestions, null, 2) }] }
  },
)

// ---- Scene beat and outcome tools ----

const sceneSlugSchema = z.string().trim().min(1).describe('Existing vault scene slug')
const recordIdSchema = z.number().int().positive()
const descriptionSchema = z.string().trim().min(1)
const sortOrderSchema = z.number().int().nonnegative().optional().describe('Display order. Omit to append after existing entries.')

async function nextSortOrder(path: string, sortOrder?: number): Promise<number> {
  if (sortOrder !== undefined) return sortOrder
  const entries: Array<{ sortOrder: number }> = await apiGet(path)
  return entries.reduce((next, entry) => Math.max(next, entry.sortOrder + 1), 0)
}

async function requireSceneBeat(sceneSlug: string, beatId: number) {
  const beats: Array<{ id: number }> = await apiGet(`/api/scenes/${encodeURIComponent(sceneSlug)}/beats`)
  if (!beats.some(beat => beat.id === beatId)) throw new Error(`Beat ${beatId} does not belong to scene "${sceneSlug}".`)
}

server.tool(
  'list_scene_beats',
  'List the prepared beats of a scene with IDs, descriptions, anchor headers, and display order. Use the IDs to add, edit or delete beat outcomes, edit or delete the beat, or record what happened during play.',
  { sceneSlug: sceneSlugSchema },
  async ({ sceneSlug }) => {
    const beats = await apiGet(`/api/scenes/${encodeURIComponent(sceneSlug)}/beats`)
    return { content: [{ type: 'text' as const, text: JSON.stringify(beats, null, 2) }] }
  },
)

server.tool(
  'create_scene_beat',
  'Add a prepared beat or improvised moment to an existing scene. Saves directly to the active campaign, not through a vault proposal.',
  {
    sceneSlug: sceneSlugSchema,
    description: descriptionSchema.describe('What might happen or the moment to capture. Wikilinks are supported.'),
    anchorHeader: z.string().trim().min(1).nullable().optional().describe('Scene markdown heading to attach the beat to, without ##. Omit for an unanchored beat.'),
    sortOrder: sortOrderSchema,
  },
  async ({ sceneSlug, description, anchorHeader, sortOrder }) => {
    await apiGet(`/api/vault/scene/${encodeURIComponent(sceneSlug)}`)
    const path = `/api/scenes/${encodeURIComponent(sceneSlug)}/beats`
    const beat = await apiPost(path, { description, anchorHeader: anchorHeader ?? null, sortOrder: await nextSortOrder(path, sortOrder) })
    return { content: [{ type: 'text' as const, text: JSON.stringify(beat, null, 2) }] }
  },
)

server.tool(
  'list_beat_outcomes',
  'List the possible outcomes for a scene beat, including outcome IDs for recording the selected result during play.',
  { sceneSlug: sceneSlugSchema, beatId: recordIdSchema.describe('Scene beat ID') },
  async ({ sceneSlug, beatId }) => {
    await requireSceneBeat(sceneSlug, beatId)
    const outcomes = await apiGet(`/api/scenes/${encodeURIComponent(sceneSlug)}/beats/${beatId}/outcomes`)
    return { content: [{ type: 'text' as const, text: JSON.stringify(outcomes, null, 2) }] }
  },
)

server.tool(
  'create_beat_outcome',
  'Add a possible outcome to a scene beat for prep. This does not record that it happened; use mark_beat_used for an actual session result.',
  {
    sceneSlug: sceneSlugSchema,
    beatId: recordIdSchema.describe('Scene beat ID'),
    description: descriptionSchema.describe('Possible result of this beat'),
    sortOrder: sortOrderSchema,
  },
  async ({ sceneSlug, beatId, description, sortOrder }) => {
    await requireSceneBeat(sceneSlug, beatId)
    const path = `/api/scenes/${encodeURIComponent(sceneSlug)}/beats/${beatId}/outcomes`
    const outcome = await apiPost(path, { description, sortOrder: await nextSortOrder(path, sortOrder) })
    return { content: [{ type: 'text' as const, text: JSON.stringify(outcome, null, 2) }] }
  },
)

server.tool(
  'list_scene_outcomes',
  'List the prepared resolution paths for an entire scene, distinct from individual beat outcomes.',
  { sceneSlug: sceneSlugSchema },
  async ({ sceneSlug }) => {
    const outcomes = await apiGet(`/api/scenes/${encodeURIComponent(sceneSlug)}/outcomes`)
    return { content: [{ type: 'text' as const, text: JSON.stringify(outcomes, null, 2) }] }
  },
)

server.tool(
  'create_scene_outcome',
  'Add a possible scene-level resolution for prep. This does not end the active scene or record that the resolution happened.',
  {
    sceneSlug: sceneSlugSchema,
    title: descriptionSchema.describe('Short name for the resolution'),
    description: descriptionSchema.optional().describe('Details or consequences of this resolution'),
    sortOrder: sortOrderSchema,
  },
  async ({ sceneSlug, title, description, sortOrder }) => {
    await apiGet(`/api/vault/scene/${encodeURIComponent(sceneSlug)}`)
    const path = `/api/scenes/${encodeURIComponent(sceneSlug)}/outcomes`
    const outcome = await apiPost(path, { title, description, sortOrder: await nextSortOrder(path, sortOrder) })
    return { content: [{ type: 'text' as const, text: JSON.stringify(outcome, null, 2) }] }
  },
)

// ---- edit and delete prepared beats and outcomes ----

const confirmSchema = z.literal(true).describe('Set to true only when the DM asked for this deletion')
const sceneBase = (sceneSlug: string) => `/api/scenes/${encodeURIComponent(sceneSlug)}`
async function requireListed(path: string, id: number, what: string) {
  const rows: Array<{ id: number }> = await apiGet(path)
  if (!rows.some(row => row.id === id)) throw new Error(`${what} ${id} was not found there; list them first to get the right id.`)
}
const changed = (fields: Record<string, unknown>) => {
  const updates = Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined))
  if (!Object.keys(updates).length) throw new Error('Nothing to change: pass at least one field.')
  return updates
}
const done = (text: string) => ({ content: [{ type: 'text' as const, text }] })

server.tool(
  'update_scene_beat',
  'Edit a prepared beat of a scene: its description, the heading it hangs under, or its order. Saves directly (no review), so only when the DM asks.',
  {
    sceneSlug: sceneSlugSchema,
    beatId: recordIdSchema.describe('Beat ID from list_scene_beats'),
    description: descriptionSchema.optional().describe('New text. Wikilinks are supported.'),
    anchorHeader: z.string().trim().min(1).nullable().optional().describe('Scene heading to attach the beat to, without ##; null to unanchor it'),
    sortOrder: z.number().int().nonnegative().optional().describe('New display order'),
  },
  async ({ sceneSlug, beatId, ...fields }) => {
    await requireSceneBeat(sceneSlug, beatId)
    await apiPut(`${sceneBase(sceneSlug)}/beats/${beatId}`, changed(fields))
    return done(`Beat ${beatId} of "${sceneSlug}" updated.`)
  },
)

server.tool(
  'delete_scene_beat',
  'Delete a prepared beat from a scene. This also deletes its outcomes and any record that it was used in a session. Only when the DM asked for it.',
  { sceneSlug: sceneSlugSchema, beatId: recordIdSchema.describe('Beat ID from list_scene_beats'), confirm: confirmSchema },
  async ({ sceneSlug, beatId }) => {
    await requireSceneBeat(sceneSlug, beatId)
    await apiDelete(`${sceneBase(sceneSlug)}/beats/${beatId}`)
    return done(`Beat ${beatId} deleted from "${sceneSlug}", with its outcomes.`)
  },
)

server.tool(
  'update_beat_outcome',
  'Edit a possible outcome of a beat (its text or order). Saves directly (no review), so only when the DM asks.',
  {
    sceneSlug: sceneSlugSchema,
    beatId: recordIdSchema.describe('Beat ID'),
    outcomeId: recordIdSchema.describe('Outcome ID from list_beat_outcomes'),
    description: descriptionSchema.optional().describe('New text'),
    sortOrder: z.number().int().nonnegative().optional().describe('New display order'),
  },
  async ({ sceneSlug, beatId, outcomeId, ...fields }) => {
    await requireSceneBeat(sceneSlug, beatId)
    await requireListed(`${sceneBase(sceneSlug)}/beats/${beatId}/outcomes`, outcomeId, 'Beat outcome')
    await apiPut(`${sceneBase(sceneSlug)}/beats/${beatId}/outcomes/${outcomeId}`, changed(fields))
    return done(`Outcome ${outcomeId} of beat ${beatId} updated.`)
  },
)

server.tool(
  'delete_beat_outcome',
  'Delete a possible outcome of a beat. Only when the DM asked for it.',
  { sceneSlug: sceneSlugSchema, beatId: recordIdSchema.describe('Beat ID'), outcomeId: recordIdSchema.describe('Outcome ID from list_beat_outcomes'), confirm: confirmSchema },
  async ({ sceneSlug, beatId, outcomeId }) => {
    await requireSceneBeat(sceneSlug, beatId)
    await requireListed(`${sceneBase(sceneSlug)}/beats/${beatId}/outcomes`, outcomeId, 'Beat outcome')
    await apiDelete(`${sceneBase(sceneSlug)}/beats/${beatId}/outcomes/${outcomeId}`)
    return done(`Outcome ${outcomeId} deleted from beat ${beatId}.`)
  },
)

server.tool(
  'update_scene_outcome',
  'Edit a prepared scene-level resolution (title, description or order). Saves directly (no review), so only when the DM asks.',
  {
    sceneSlug: sceneSlugSchema,
    outcomeId: recordIdSchema.describe('Scene outcome ID from list_scene_outcomes'),
    title: descriptionSchema.optional().describe('New short name'),
    description: z.string().trim().optional().describe('New details'),
    sortOrder: z.number().int().nonnegative().optional().describe('New display order'),
  },
  async ({ sceneSlug, outcomeId, ...fields }) => {
    await requireListed(`${sceneBase(sceneSlug)}/outcomes`, outcomeId, 'Scene outcome')
    await apiPut(`${sceneBase(sceneSlug)}/outcomes/${outcomeId}`, changed(fields))
    return done(`Scene outcome ${outcomeId} of "${sceneSlug}" updated.`)
  },
)

server.tool(
  'delete_scene_outcome',
  'Delete a prepared scene-level resolution. Only when the DM asked for it.',
  { sceneSlug: sceneSlugSchema, outcomeId: recordIdSchema.describe('Scene outcome ID from list_scene_outcomes'), confirm: confirmSchema },
  async ({ sceneSlug, outcomeId }) => {
    await requireListed(`${sceneBase(sceneSlug)}/outcomes`, outcomeId, 'Scene outcome')
    await apiDelete(`${sceneBase(sceneSlug)}/outcomes/${outcomeId}`)
    return done(`Scene outcome ${outcomeId} deleted from "${sceneSlug}".`)
  },
)

server.tool(
  'list_session_beat_usage',
  'Read which beats happened in a session and their recorded outcomes. Use before recording notes to avoid duplicates.',
  { sessionId: recordIdSchema.describe('Session ID') },
  async ({ sessionId }) => {
    const usage = await apiGet(`/api/sessions/${sessionId}/beat-usage`)
    return { content: [{ type: 'text' as const, text: JSON.stringify(usage, null, 2) }] }
  },
)

server.tool(
  'mark_beat_used',
  'Record that a beat happened in a session and add it to the timeline. Choose a prepared outcomeId OR provide a customOutcome note; omit both to record only the beat.',
  {
    sessionId: recordIdSchema.describe('Session ID'),
    beatId: recordIdSchema.describe('Scene beat ID from list_scene_beats'),
    outcomeId: recordIdSchema.optional().describe('Prepared outcome ID belonging to this beat'),
    customOutcome: descriptionSchema.optional().describe('What actually happened, if no prepared outcome fits'),
  },
  async ({ sessionId, beatId, outcomeId, customOutcome }) => {
    if (outcomeId !== undefined && customOutcome !== undefined) throw new Error('Choose outcomeId or customOutcome, not both.')
    const usage = await apiPost(`/api/sessions/${sessionId}/beat-usage`, { beatId, outcomeId, customOutcome })
    return { content: [{ type: 'text' as const, text: JSON.stringify(usage, null, 2) }] }
  },
)

// ---- Thread tools ----

server.tool(
  'list_threads',
  'List campaign-level plot threads, optionally filtered by status',
  {
    status: z.enum(['open', 'resolved']).optional().describe('Filter by thread status'),
  },
  async ({ status }) => {
    const query = status ? `?status=${status}` : ''
    const threads = await apiGet(`/api/threads${query}`)
    return { content: [{ type: 'text' as const, text: JSON.stringify(threads, null, 2) }] }
  },
)

server.tool(
  'create_thread',
  'Create a new campaign-level plot thread',
  {
    description: z.string().describe('What this thread is about'),
    priority: z.enum(['urgent', 'active', 'background']).default('active').describe('Thread priority'),
  },
  async ({ description, priority }) => {
    const thread = await apiPost('/api/threads', { description, priority })
    return { content: [{ type: 'text' as const, text: JSON.stringify(thread, null, 2) }] }
  },
)

server.tool(
  'update_thread',
  'Update a thread\'s description, priority, or status',
  {
    threadId: z.number().describe('Thread ID'),
    description: z.string().optional().describe('New description'),
    priority: z.enum(['urgent', 'active', 'background']).optional().describe('New priority'),
    status: z.enum(['open', 'resolved']).optional().describe('New status'),
  },
  async ({ threadId, ...updates }) => {
    const thread = await apiPut(`/api/threads/${threadId}`, updates)
    return { content: [{ type: 'text' as const, text: JSON.stringify(thread, null, 2) }] }
  },
)

// ---- Thread-scene link tools ----

server.tool(
  'link_thread_scenes',
  'Set which scenes are linked to a thread (replaces all existing links)',
  {
    threadId: z.number().describe('Thread ID'),
    sceneSlugs: z.array(z.string()).describe('Scene slugs to link'),
  },
  async ({ threadId, sceneSlugs }) => {
    const result = await apiPut(`/api/threads/${threadId}/scenes`, { sceneSlugs })
    return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] }
  },
)

server.tool(
  'get_thread_scenes',
  'Get scene slugs linked to a thread',
  {
    threadId: z.number().describe('Thread ID'),
  },
  async ({ threadId }) => {
    const scenes = await apiGet(`/api/threads/${threadId}/scenes`)
    return { content: [{ type: 'text' as const, text: JSON.stringify(scenes, null, 2) }] }
  },
)

server.tool(
  'get_scene_threads',
  'Get threads linked to a scene (reverse lookup)',
  {
    sceneSlug: z.string().describe('Scene slug'),
  },
  async ({ sceneSlug }) => {
    const threads = await apiGet(`/api/threads/by-scene/${encodeURIComponent(sceneSlug)}`)
    return { content: [{ type: 'text' as const, text: JSON.stringify(threads, null, 2) }] }
  },
)

async function main() {
  const transport = new StdioServerTransport()
  await server.connect(transport)
}

main()
