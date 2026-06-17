import { describe, it, expect } from 'vitest'
import { parseSdkMessage } from '~/server/utils/cliManager'

describe('CLI Manager', () => {
  describe('parseSdkMessage', () => {
    it('parses an assistant text message', () => {
      const msg = {
        type: 'assistant',
        message: {
          role: 'assistant',
          content: [{ type: 'text', text: 'Hello DM!' }],
        },
      }
      const result = parseSdkMessage(msg)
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
      const result = parseSdkMessage(msg)
      expect(result).toEqual({ type: 'tool_call', tool: 'read_entity', args: { entityType: 'npc', slug: 'bob' } })
    })

    it('parses a result message', () => {
      const msg = { type: 'result', session_id: 'sess-123' }
      const result = parseSdkMessage(msg)
      expect(result).toEqual({ type: 'done', sessionId: 'sess-123' })
    })
  })
})
