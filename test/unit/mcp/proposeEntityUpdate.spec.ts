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

describe('MCP propose_entity_update', () => {
  const fetchMock = vi.fn<typeof fetch>()
  beforeAll(async () => { await import('../../../mcp/server') })
  beforeEach(() => { fetchMock.mockReset(); vi.stubGlobal('fetch', fetchMock) })
  afterEach(() => vi.unstubAllGlobals())

  const call = (input: Record<string, unknown>) => {
    const tool = tools.get('propose_entity_update')!
    return tool.handler(z.object(tool.schema).parse(input))
  }

  it('rejects empty changes without calling the API when no attachImage is given', async () => {
    const result = await call({
      entityType: 'npc',
      slug: 'captain-hale-dunmore',
      changes: [],
      reasoning: 'test',
    })
    expect(result.isError).toBe(true)
    expect(result.content[0]!.text).toContain('Not proposed:')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('rejects pure no-op changes without calling the API', async () => {
    const result = await call({
      entityType: 'npc',
      slug: 'captain-hale-dunmore',
      changes: [{ field: 'body', old: 'Same', new: 'Same' }],
      reasoning: 'no-op',
    })
    expect(result.isError).toBe(true)
    expect(result.content[0]!.text).toContain('no actual changes')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('allows empty changes when attachImage is provided', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ id: 40 })))
    const result = await call({
      entityType: 'npc',
      slug: 'captain-hale-dunmore',
      changes: [],
      reasoning: 'Attach portrait',
      attachImage: { sourceId: 'upload-1', filename: 'hale.png' },
    })
    expect(result.isError).toBeUndefined()
    expect(result.content[0]!.text).toContain('Proposal #40')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('forwards valid changes and surfaces API 400 errors as isError so Quill retries', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ id: 41 })))
    const ok = await call({
      entityType: 'npc',
      slug: 'captain-hale-dunmore',
      changes: [{ field: 'body', old: 'Old', new: 'New' }],
      reasoning: 'Add transformation',
    })
    expect(ok.isError).toBeUndefined()
    expect(ok.content[0]!.text).toContain('Proposal #41')

    fetchMock.mockResolvedValueOnce(new Response('{"statusMessage":"Invalid encounter field: role"}', { status: 400 }))
    const err = await call({
      entityType: 'adversary',
      slug: 'bear',
      changes: [{ field: 'role', old: 'bruiser', new: 'invalid' }],
      reasoning: 'Bad role',
    })
    expect(err.isError).toBe(true)
    expect(err.content[0]!.text).toBe('Not proposed: Invalid encounter field: role')
  })
})
