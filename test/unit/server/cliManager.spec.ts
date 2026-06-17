import { describe, it, expect } from 'vitest'
import { parseStreamMessage } from '~/server/utils/cliManager'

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
})
