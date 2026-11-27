import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { z, type ZodType } from 'zod'

type ToolResult = { content: Array<{ type: string; text: string }> }
type Tool = {
  schema: Record<string, ZodType>
  handler: (input: Record<string, unknown>) => Promise<ToolResult>
}
const { tools } = vi.hoisted(() => ({ tools: new Map<string, Tool>() }))
vi.mock('@modelcontextprotocol/sdk/server/mcp.js', () => ({
  McpServer: class {
    tool(name: string, _description: string, schema: Tool['schema'], handler: Tool['handler']) {
      tools.set(name, { schema, handler })
    }
    async connect() {}
  },
}))
vi.mock('@modelcontextprotocol/sdk/server/stdio.js', () => ({ StdioServerTransport: class {} }))

describe('MCP scene beats and outcomes', () => {
  const fetchMock = vi.fn<typeof fetch>()
  const slug = 'ambush & reveal'
  const path = '/api/scenes/ambush%20%26%20reveal'
  beforeAll(async () => { await import('../../../mcp/server') })
  beforeEach(() => {
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => vi.unstubAllGlobals())

  async function call(name: string, input: Record<string, unknown>) {
    const tool = tools.get(name)!
    return tool.handler(z.object(tool.schema).parse(input))
  }
  function reply(value: unknown, status = 200) {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(value), { status }))
  }
  function expectPost(index: number, endpoint: string, body: unknown) {
    const [url, init] = fetchMock.mock.calls[index]!
    expect(String(url).endsWith(endpoint)).toBe(true)
    expect(init?.method).toBe('POST')
    expect(JSON.parse(String(init?.body))).toEqual(body)
  }

  it.each([
    ['list_scene_beats', { sceneSlug: slug }, `${path}/beats`],
    ['list_scene_outcomes', { sceneSlug: slug }, `${path}/outcomes`],
    ['list_session_beat_usage', { sessionId: 42 }, '/api/sessions/42/beat-usage'],
  ])('%s reads existing entries and returns their IDs', async (name, input, endpoint) => {
    const entries = [{ id: 12, description: 'The guide reveals the trap' }]
    reply(entries)
    const result = await call(name as string, input as Record<string, unknown>)
    expect(String(fetchMock.mock.calls[0]![0]).endsWith(endpoint as string)).toBe(true)
    expect(JSON.parse(result.content[0]!.text)).toEqual(entries)
  })

  it('creates an anchored beat appended after the highest existing order', async () => {
    reply({ slug })
    reply([{ sortOrder: 7 }, { sortOrder: 2 }])
    const beat = { id: 12, sceneSlug: slug, description: 'An ambush', anchorHeader: 'Challenge', sortOrder: 8 }
    reply(beat)
    const result = await call('create_scene_beat', { sceneSlug: slug, description: 'An ambush', anchorHeader: 'Challenge' })
    expectPost(2, `${path}/beats`, { description: 'An ambush', anchorHeader: 'Challenge', sortOrder: 8 })
    expect(JSON.parse(result.content[0]!.text)).toEqual(beat)
  })

  it('starts an empty scene at order zero and defaults to an unanchored beat', async () => {
    reply({ slug })
    reply([])
    reply({ id: 12 })
    await call('create_scene_beat', { sceneSlug: slug, description: '  An ambush  ' })
    expectPost(2, `${path}/beats`, { description: 'An ambush', anchorHeader: null, sortOrder: 0 })
  })

  it('respects an explicit beat order without reading existing entries', async () => {
    reply({ slug })
    reply({ id: 12 })
    await call('create_scene_beat', { sceneSlug: slug, description: 'An ambush', sortOrder: 3 })
    expectPost(1, `${path}/beats`, { description: 'An ambush', anchorHeader: null, sortOrder: 3 })
  })

  it('lists a beat’s outcomes after checking scene ownership', async () => {
    reply([{ id: 12 }])
    reply([{ id: 18, description: 'The party flees' }])
    const result = await call('list_beat_outcomes', { sceneSlug: slug, beatId: 12 })
    expect(String(fetchMock.mock.calls[1]![0]).endsWith(`${path}/beats/12/outcomes`)).toBe(true)
    expect(JSON.parse(result.content[0]!.text)).toEqual([{ id: 18, description: 'The party flees' }])
  })

  it('creates a possible beat outcome, appended by default', async () => {
    reply([{ id: 12 }])
    reply([{ sortOrder: 3 }])
    reply({ id: 18 })
    await call('create_beat_outcome', { sceneSlug: slug, beatId: 12, description: 'The party flees' })
    expectPost(2, `${path}/beats/12/outcomes`, { description: 'The party flees', sortOrder: 4 })
  })

  it.each(['list_beat_outcomes', 'create_beat_outcome'])('%s rejects a beat from another scene', async name => {
    reply([{ id: 99 }])
    await expect(call(name, { sceneSlug: slug, beatId: 12, description: 'The party flees' })).rejects.toThrow('does not belong')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('creates a scene-level resolution without marking any beat used', async () => {
    reply({ slug })
    reply([{ sortOrder: 5 }])
    reply({ id: 19 })
    await call('create_scene_outcome', { sceneSlug: slug, title: 'Escape', description: 'The party reaches the river.' })
    expectPost(2, `${path}/outcomes`, { title: 'Escape', description: 'The party reaches the river.', sortOrder: 6 })
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it.each([
    {},
    { outcomeId: 18 },
    { customOutcome: 'The party negotiated with the guide.' },
  ])('records actual beat usage with %j', async outcome => {
    reply({ sessionId: 42, beatId: 12, ...outcome })
    const result = await call('mark_beat_used', { sessionId: 42, beatId: 12, ...outcome })
    expectPost(0, '/api/sessions/42/beat-usage', { beatId: 12, ...outcome })
    expect(JSON.parse(result.content[0]!.text)).toMatchObject({ sessionId: 42, beatId: 12 })
  })

  it('rejects conflicting recorded outcomes before writing', async () => {
    await expect(call('mark_beat_used', { sessionId: 42, beatId: 12, outcomeId: 18, customOutcome: 'Fled' })).rejects.toThrow('not both')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each([
    ['create_scene_beat', { sceneSlug: slug, description: ' ' }],
    ['create_scene_beat', { sceneSlug: '', description: 'Ambush' }],
    ['create_scene_beat', { sceneSlug: slug, description: 'Ambush', sortOrder: -1 }],
    ['create_beat_outcome', { sceneSlug: slug, beatId: 1.5, description: 'Escaped' }],
    ['create_scene_outcome', { sceneSlug: slug, title: ' ' }],
    ['mark_beat_used', { sessionId: 0, beatId: 12 }],
    ['mark_beat_used', { sessionId: 42, beatId: 12, customOutcome: ' ' }],
  ])('%s rejects invalid input %j', async (name, input) => {
    await expect(call(name, input)).rejects.toThrow()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('surfaces API failures and does not write when append lookup fails', async () => {
    reply({ slug })
    reply({ message: 'Campaign unavailable' }, 503)
    await expect(call('create_scene_beat', { sceneSlug: slug, description: 'Ambush' })).rejects.toThrow('API error 503')
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it.each(['create_scene_beat', 'create_scene_outcome'])('%s refuses to create entries for a missing vault scene', async name => {
    reply({ message: 'Entity not found' }, 404)
    await expect(call(name, { sceneSlug: slug, description: 'Ambush', title: 'Escaped' })).rejects.toThrow('API error 404')
    expect(String(fetchMock.mock.calls[0]![0]).endsWith('/api/vault/scene/ambush%20%26%20reveal')).toBe(true)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

describe('MCP beat and outcome edits', () => {
  const fetchMock = vi.fn<typeof fetch>()
  beforeEach(() => { fetchMock.mockReset(); vi.stubGlobal('fetch', fetchMock) })
  afterEach(() => vi.unstubAllGlobals())
  const ok = (value: unknown) => fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(value)))
  async function call(name: string, input: Record<string, unknown>) {
    const tool = tools.get(name)!
    return tool.handler(z.object(tool.schema).parse(input))
  }
  const sent = (i: number) => [String(fetchMock.mock.calls[i]![0]).replace(/^https?:\/\/[^/]+/, ''), fetchMock.mock.calls[i]![1]?.method, fetchMock.mock.calls[i]![1]?.body]

  it('edits a beat only after checking it belongs to the scene, sending only the given fields', async () => {
    ok([{ id: 4 }]); ok({ ok: true })
    await call('update_scene_beat', { sceneSlug: 'the-howe', beatId: 4, description: 'The stone wakes' })
    expect(sent(1)).toEqual(['/api/scenes/the-howe/beats/4', 'PUT', JSON.stringify({ description: 'The stone wakes' })])
    ok([{ id: 4 }])
    await expect(call('update_scene_beat', { sceneSlug: 'the-howe', beatId: 9, description: 'x' })).rejects.toThrow('does not belong')
  })

  it('needs confirm to delete, and checks the outcome belongs to the beat', async () => {
    const tool = tools.get('delete_scene_beat')!
    expect(() => z.object(tool.schema).parse({ sceneSlug: 'the-howe', beatId: 4 })).toThrow()
    ok([{ id: 4 }]); ok([{ id: 7 }]); ok({ ok: true })
    await call('delete_beat_outcome', { sceneSlug: 'the-howe', beatId: 4, outcomeId: 7, confirm: true })
    expect(sent(2).slice(0, 2)).toEqual(['/api/scenes/the-howe/beats/4/outcomes/7', 'DELETE'])
    ok([{ id: 4 }]); ok([{ id: 8 }])
    await expect(call('delete_beat_outcome', { sceneSlug: 'the-howe', beatId: 4, outcomeId: 7, confirm: true })).rejects.toThrow('not found')
  })

  it('refuses an edit with nothing to change', async () => {
    ok([{ id: 2 }])
    await expect(call('update_scene_outcome', { sceneSlug: 'the-howe', outcomeId: 2 })).rejects.toThrow('Nothing to change')
  })
})
