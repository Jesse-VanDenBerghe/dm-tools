import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'
import { ENTITY_TYPES } from '../server/utils/entityTypes'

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
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`API error ${res.status}: ${await res.text()}`)
  return res.json()
}

async function apiPut(path: string, body: unknown) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`API error ${res.status}: ${await res.text()}`)
  return res.json()
}

async function apiDelete(path: string) {
  const res = await fetch(`${BASE_URL}${path}`, { method: 'DELETE' })
  if (!res.ok) throw new Error(`API error ${res.status}: ${await res.text()}`)
  return res.json()
}

const server = new McpServer({
  name: 'dm-tools',
  version: '1.0.0',
})

server.tool(
  'read_entity',
  'Read a single entity from the vault (frontmatter + body)',
  {
    entityType: entityTypeSchema,
    slug: z.string().describe('The entity slug (URL-safe identifier from frontmatter, not the filename)'),
  },
  async ({ entityType, slug }) => {
    const entity = await apiGet(`/api/vault/${entityType}/${slug}`)
    return { content: [{ type: 'text' as const, text: JSON.stringify(entity, null, 2) }] }
  },
)

server.tool(
  'search_entities',
  'Search entities by name or tags',
  {
    query: z.string().describe('Search query to match against entity names and tags'),
  },
  async ({ query }) => {
    const results = await apiGet(`/api/vault/search?q=${encodeURIComponent(query)}`)
    return { content: [{ type: 'text' as const, text: JSON.stringify(results, null, 2) }] }
  },
)

server.tool(
  'list_entities',
  'List all entities, optionally filtered by type',
  {
    entityType: entityTypeSchema.optional()
      .describe('Filter by entity type. Omit to list all types.'),
  },
  async ({ entityType }) => {
    const query = entityType ? `?type=${entityType}` : ''
    const results = await apiGet(`/api/vault/entities${query}`)
    return { content: [{ type: 'text' as const, text: JSON.stringify(results, null, 2) }] }
  },
)

server.tool(
  'propose_entity_update',
  'Propose changes to an entity for the DM to review. For new entities, set all old values to null. Use attachImage to associate an uploaded image with the entity.',
  {
    entityType: entityTypeSchema,
    slug: z.string().describe('Entity slug (URL-safe identifier, e.g. "goblin-king" for an entity named "Goblin King")'),
    changes: z.array(z.object({
      field: z.string().describe('Frontmatter field name, or "body" for the markdown body'),
      old: z.unknown().describe('Current value (null for new fields/entities)'),
      new: z.unknown().describe('Proposed new value'),
    })),
    reasoning: z.string().describe('Brief explanation of why these changes make sense'),
    attachImage: z.object({
      sourceId: z.string().describe('Upload UUID from the attached image'),
      filename: z.string().describe('Desired filename in the vault (e.g. map.png)'),
    }).optional().describe('Attach an uploaded image to this entity'),
  },
  async ({ entityType, slug, changes, reasoning, attachImage }) => {
    const proposal = await apiPost('/api/ai/proposals', {
      entityType,
      slug,
      changes: JSON.stringify(changes),
      reasoning,
      attachImage: attachImage ? JSON.stringify(attachImage) : undefined,
    })
    return {
      content: [{
        type: 'text' as const,
        text: `Proposal #${proposal.id} created for ${entityType}/${slug}. The DM will review your changes in the UI.`,
      }],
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
  'List the prepared beats of a scene with IDs, descriptions, anchor headers, and display order. Use the IDs to add beat outcomes or record what happened during play.',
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
