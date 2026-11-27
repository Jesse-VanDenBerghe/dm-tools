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

const stats = {
  name: 'Heath Wolf', tier: 1, role: 'skulk', difficulty: 11, maxHp: 4, maxStress: 2, thresholdMajor: 5, thresholdSevere: 9,
  attackModifier: 1, attackName: 'Bite', attackRange: 'melee', attackDamage: '1d6+2', attackDamageType: 'physical',
  motivesTactics: 'Circle the weak', experiences: 'Tracking +2', reasoning: 'A pack hunter',
}

describe('MCP propose_stat_block', () => {
  const fetchMock = vi.fn<typeof fetch>()
  beforeAll(async () => { await import('../../../mcp/server') })
  beforeEach(() => { fetchMock.mockReset(); vi.stubGlobal('fetch', fetchMock) })
  afterEach(() => vi.unstubAllGlobals())

  const call = (input: Record<string, unknown>) => {
    const tool = tools.get('propose_stat_block')!
    return tool.handler(z.object(tool.schema).parse(input))
  }
  const reply = (value: unknown, status = 200) => fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(value), { status }))
  const posted = () => JSON.parse(String(fetchMock.mock.calls[1]![1]?.body))

  it('describes the feature format in the tool description', () => {
    expect(tools.get('propose_stat_block')!.description).toContain('onSuccess')
    expect(tools.get('propose_stat_block')!.description).toContain('attack.declared')
  })

  it('proposes a new adversary with its features and body', async () => {
    reply({ error: 'not found' }, 404)
    reply({ id: 7 })
    const actions = [{ id: 'pack', name: 'Pack Tactics', type: 'passive', fearCost: 0, description: 'Advantage with an ally adjacent.', trigger: '' }]
    const result = await call({ kind: 'adversary', slug: 'heath-wolf', ...stats, actions, body: 'A lean grey wolf.' })
    expect(result.content[0]!.text).toContain('Proposal #7')
    const body = posted()
    expect(body.entityType).toBe('adversary')
    const changes = JSON.parse(body.changes) as Array<{ field: string; old: unknown; new: unknown }>
    expect(changes).toEqual(expect.arrayContaining([
      { field: 'name', old: null, new: 'Heath Wolf' },
      { field: 'role', old: null, new: 'skulk' },
      { field: 'actions', old: null, new: actions },
      { field: 'body', old: null, new: 'A lean grey wolf.' },
    ]))
  })

  it('gives an existing NPC combat stats without touching their name or story', async () => {
    reply({ data: { name: 'Ari the Reeve', combatRole: 'support' }, body: 'Story' })
    reply({ id: 8 })
    await call({ kind: 'npc', slug: 'reeve', ...stats, body: 'ignored' })
    const changes = JSON.parse(posted().changes) as Array<{ field: string; old: unknown }>
    expect(changes.map(c => c.field)).not.toContain('name')
    expect(changes.map(c => c.field)).not.toContain('body')
    expect(changes).toContainEqual({ field: 'combatRole', old: 'support', new: 'skulk' })
  })

  it('returns the validation error so Quill can fix it', async () => {
    reply({ error: 'not found' }, 404)
    fetchMock.mockResolvedValueOnce(new Response('{"statusMessage":"Invalid encounter field: steps"}', { status: 400 }))
    const result = await call({ kind: 'adversary', slug: 'heath-wolf', ...stats })
    expect(result.isError).toBe(true)
    expect(result.content[0]!.text).toContain('Invalid encounter field: steps')
  })
})

describe('MCP search and list summaries', () => {
  const fetchMock = vi.fn<typeof fetch>()
  beforeEach(() => { fetchMock.mockReset(); vi.stubGlobal('fetch', fetchMock) })
  afterEach(() => vi.unstubAllGlobals())

  it('returns short rows instead of whole entries, capped with a note', async () => {
    const entity = (i: number) => ({ entityType: 'npc', slug: `n${i}`, data: { name: `NPC ${i}`, role: 'smith', tags: ['selvik'], status: 'alive', secretNotes: 'x'.repeat(5000) }, body: `# Heading\n\n${'Long story. '.repeat(200)}` })
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(Array.from({ length: 35 }, (_, i) => entity(i)))))
    const tool = tools.get('search_entities')!
    const result = await tool.handler(z.object(tool.schema).parse({ query: 'smith' }))
    const parsed = JSON.parse(result.content[0]!.text) as { results: Array<Record<string, unknown>>; note: string }
    expect(parsed.results).toHaveLength(30)
    expect(parsed.note).toContain('5 more')
    expect(parsed.results[0]).toEqual({ entityType: 'npc', slug: 'n0', name: 'NPC 0', kind: 'smith', status: 'alive', tags: ['selvik'], summary: expect.stringMatching(/^Long story\..*…$/) })
    expect(result.content[0]!.text.length).toBeLessThan(15000)
  })
})
