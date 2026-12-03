import { describe, it, expect } from 'vitest'
import { parseStreamMessage, parseAgyStreamMessage, buildContentBlocks } from '~/server/utils/cliManager'

describe('CLI Manager', () => {
  describe('parseStreamMessage', () => {
    it('parses an assistant text message with nested content', () => {
      const msg = {
        type: 'assistant',
        message: {
          role: 'assistant',
          content: [{ type: 'text', text: 'Hello DM!' }],
        },
      }
      const result = parseStreamMessage(msg)
      expect(result).toEqual({ type: 'text', content: 'Hello DM!' })
    })

    it('parses an assistant text message with top-level content', () => {
      const msg = {
        type: 'assistant',
        content: [{ type: 'text', text: 'Hello DM!' }],
      }
      const result = parseStreamMessage(msg)
      expect(result).toEqual({ type: 'text', content: 'Hello DM!' })
    })

    it('parses a tool_use message', () => {
      const msg = {
        type: 'assistant',
        message: {
          role: 'assistant',
          content: [{ type: 'tool_use', name: 'read_entity', input: { entityType: 'npc', slug: 'bob' } }],
        },
      }
      const result = parseStreamMessage(msg)
      expect(result).toEqual({ type: 'tool_call', tool: 'read_entity', args: { entityType: 'npc', slug: 'bob' } })
    })

    it('parses a result message with session id', () => {
      const msg = { type: 'result', session_id: 'sess-123' }
      const result = parseStreamMessage(msg)
      expect(result).toEqual({ type: 'done', sessionId: 'sess-123' })
    })

    it('returns null for system messages', () => {
      const msg = { type: 'system', subtype: 'init', session_id: 'sess-123' }
      expect(parseStreamMessage(msg)).toBeNull()
    })

    it('parses content_block_delta for streaming text', () => {
      const msg = {
        type: 'content_block_delta',
        delta: { type: 'text_delta', text: 'chunk' },
      }
      const result = parseStreamMessage(msg)
      expect(result).toEqual({ type: 'text', content: 'chunk' })
    })
  })

  describe('parseAgyStreamMessage', () => {
    it('returns null for init and user_input step updates', () => {
      expect(parseAgyStreamMessage({ event: 'init', conversation_id: 'agy-1', init: {} })).toBeNull()
      expect(parseAgyStreamMessage({ event: 'step_update', step_update: { step_type: 'user_input', state: 'DONE' } })).toBeNull()
    })

    it('parses agent_response text_delta step updates', () => {
      expect(parseAgyStreamMessage({
        event: 'step_update',
        step_update: { step_type: 'agent_response', state: 'ACTIVE', text_delta: 'Greetings DM!' },
      })).toEqual({
        type: 'text',
        content: 'Greetings DM!',
      })
    })

    it('parses call_mcp_tool ACTIVE events and ignores built-in non-MCP tools', () => {
      expect(parseAgyStreamMessage({
        event: 'step_update',
        step_update: {
          step_type: 'tool',
          state: 'ACTIVE',
          tool_name: 'read_file',
          tool_info: { name: 'read_file', parameters: { Path: '/tmp/a.json' } },
        },
      })).toBeNull()

      expect(parseAgyStreamMessage({
        event: 'step_update',
        step_update: {
          step_type: 'tool',
          state: 'ACTIVE',
          tool_name: 'call_mcp_tool',
          tool_info: {
            name: 'call_mcp_tool',
            parameters: { ServerName: 'dm-tools', ToolName: 'list_entities', Arguments: { entityType: 'npc' } },
          },
        },
      })).toEqual({
        type: 'tool_call',
        tool: 'list_entities',
        args: { entityType: 'npc' },
      })
    })

    it('ignores DONE call_mcp_tool events so proposals are not duplicated beyond /api/ai/proposals', () => {
      expect(parseAgyStreamMessage({
        event: 'step_update',
        step_update: {
          step_type: 'tool',
          state: 'DONE',
          tool_name: 'call_mcp_tool',
          tool_info: {
            parameters: { ServerName: 'dm-tools', ToolName: 'propose_entity_update', Arguments: { entityType: 'npc', slug: 'kael' } },
            output: 'Proposal #42 created for npc/kael.',
          },
        },
      })).toBeNull()
    })

    it('parses result events as done with conversation_id', () => {
      expect(parseAgyStreamMessage({
        event: 'result',
        result: { conversation_id: 'agy-1', status: 'SUCCESS', response: 'Done.' },
      })).toEqual({
        type: 'done',
        sessionId: 'agy-1',
      })
      expect(parseAgyStreamMessage({
        event: 'result',
        result: { conversation_id: '', status: 'ERROR', error: 'Boom' },
      })).toEqual({
        type: 'done',
        sessionId: undefined,
      })
    })
  })

  describe('buildContentBlocks', () => {
    it('returns a single text block when no images', () => {
      const blocks = buildContentBlocks('Hello world', [])
      expect(blocks).toEqual([{ type: 'text', text: 'Hello world' }])
    })

    it('prepends image blocks before text', () => {
      const images = [{ data: 'abc123', mediaType: 'image/png' }]
      const blocks = buildContentBlocks('Describe this', images)
      expect(blocks).toEqual([
        { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'abc123' } },
        { type: 'text', text: 'Describe this' },
      ])
    })

    it('handles multiple images', () => {
      const images = [
        { data: 'img1', mediaType: 'image/png' },
        { data: 'img2', mediaType: 'image/jpeg' },
      ]
      const blocks = buildContentBlocks('Two maps', images)
      expect(blocks).toHaveLength(3)
      expect(blocks[0].type).toBe('image')
      expect(blocks[1].type).toBe('image')
      expect(blocks[2].type).toBe('text')
    })
  })
})
