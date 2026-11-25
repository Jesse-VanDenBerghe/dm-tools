import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { ZodType } from 'zod'
import { ENTITY_TYPES } from '~/server/utils/entityTypes'

const { schemas } = vi.hoisted(() => ({ schemas: new Map<string, Record<string, ZodType>>() }))

vi.mock('@modelcontextprotocol/sdk/server/mcp.js', () => ({
  McpServer: class {
    tool(name: string, _description: string, schema: Record<string, ZodType>) {
      schemas.set(name, schema)
    }
    async connect() {}
  },
}))
vi.mock('@modelcontextprotocol/sdk/server/stdio.js', () => ({ StdioServerTransport: class {} }))

describe('MCP vault entity types', () => {
  beforeAll(async () => {
    await import('../../../mcp/server')
  })

  it.each(['read_entity', 'list_entities', 'propose_entity_update'])('%s accepts the registered adversary and environment libraries', (tool) => {
    const schema = schemas.get(tool)?.entityType
    expect(schema).toBeDefined()
    for (const type of ENTITY_TYPES) expect(schema!.safeParse(type).success).toBe(true)
    expect(schema!.safeParse('unregistered').success).toBe(false)
  })
})
