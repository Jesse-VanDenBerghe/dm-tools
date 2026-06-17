import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'

const BASE_URL = process.env.NUXT_BASE_URL || 'http://localhost:3000'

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

const server = new McpServer({
  name: 'dm-tools',
  version: '1.0.0',
})

server.tool(
  'read_entity',
  'Read a single entity from the vault (frontmatter + body)',
  {
    entityType: z.enum(['npc', 'location', 'faction', 'item', 'lore', 'scene']),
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
    entityType: z.enum(['npc', 'location', 'faction', 'item', 'lore', 'scene']).optional()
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
    entityType: z.enum(['npc', 'location', 'faction', 'item', 'lore', 'scene']),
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

async function main() {
  const transport = new StdioServerTransport()
  await server.connect(transport)
}

main()
