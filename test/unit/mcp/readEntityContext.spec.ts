import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { z, type ZodType } from 'zod'

type ToolResult = { content: Array<{ type: string; text: string }>; isError?: boolean }
type Tool = { description: string; schema: Record<string, ZodType>; handler: (input: Record<string, unknown>) => Promise<ToolResult> }
const { tools } = vi.hoisted(() => ({ tools: new Map<string, Tool>() }))

vi.mock('@modelcontextprotocol/sdk/server/mcp.js', () => ({
  McpServer: class {
    tool(name: string, description: string, schema: Tool['schema'], handler: Tool['handler']) {
      tools.set(name, { description, schema, handler })
    }
    async connect() {}
  },
}))
vi.mock('@modelcontextprotocol/sdk/server/stdio.js', () => ({ StdioServerTransport: class {} }))

describe('MCP read_entity context bundling', () => {
  const fetchMock = vi.fn<typeof fetch>()
  beforeAll(async () => { await import('../../../mcp/server') })
  beforeEach(() => { fetchMock.mockReset(); vi.stubGlobal('fetch', fetchMock) })
  afterEach(() => vi.unstubAllGlobals())

  const call = (input: Record<string, unknown>) => {
    const tool = tools.get('read_entity')!
    return tool.handler(z.object(tool.schema).parse(input))
  }

  it('requests includeContext=1 by default and strips obsidianUri from output', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({
      entityType: 'npc',
      slug: 'pink-the-pony',
      data: { name: 'Pink' },
      body: 'A pony.',
      obsidianUri: 'obsidian://open?vault=Vault&file=Pink',
      linked: [{ entityType: 'location', slug: 'hot-spring', name: 'Hot Spring' }],
      backlinks: [{ entityType: 'scene', slug: 'act-one', name: 'Act One', snippet: 'Pink pulled the sled.' }],
    })))

    const result = await call({ entityType: 'npc', slug: 'pink-the-pony' })
    expect(fetchMock).toHaveBeenCalledWith('http://localhost:3000/api/vault/npc/pink-the-pony?includeContext=1')
    const parsed = JSON.parse(result.content[0]!.text) as Record<string, unknown>
    expect(parsed.obsidianUri).toBeUndefined()
    expect(parsed.linked).toHaveLength(1)
    expect(parsed.backlinks).toHaveLength(1)
  })

  it('omits includeContext when includeLinks is false', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({
      entityType: 'npc',
      slug: 'pink-the-pony',
      data: { name: 'Pink' },
      body: 'A pony.',
      obsidianUri: 'obsidian://open?vault=Vault&file=Pink',
    })))

    const result = await call({ entityType: 'npc', slug: 'pink-the-pony', includeLinks: false })
    expect(fetchMock).toHaveBeenCalledWith('http://localhost:3000/api/vault/npc/pink-the-pony')
    const parsed = JSON.parse(result.content[0]!.text) as Record<string, unknown>
    expect(parsed.obsidianUri).toBeUndefined()
    expect(parsed.slug).toBe('pink-the-pony')
  })
})
