import { describe, it, expect, vi } from 'vitest'

vi.mock('fs/promises', () => ({
  readFile: vi.fn(),
}))
vi.mock('fs', () => ({
  existsSync: vi.fn(() => true),
}))

import { loadCliHistory } from '~/server/utils/cliHistory'
import { readFile } from 'fs/promises'

function jsonl(...lines: Record<string, unknown>[]): string {
  return lines.map(l => JSON.stringify(l)).join('\n')
}

describe('cliHistory', () => {
  it('extracts user messages from queue-operation enqueue', async () => {
    vi.mocked(readFile).mockResolvedValue(jsonl(
      {
        type: 'queue-operation',
        operation: 'enqueue',
        timestamp: '2026-06-17T09:00:00Z',
        content: 'You are a tabletop RPG assistant for the campaign "Test".\n\nThe DM needs your help. Use your tools to look up any entities (NPCs, locations, factions, items, lore, scenes) that are relevant to the conversation.\n\nWhen proposing changes to entities, always use the propose_entity_update tool.\n\nCreate me a random npc',
      },
    ))

    const messages = await loadCliHistory('test-session')
    expect(messages).toHaveLength(1)
    expect(messages[0].role).toBe('user')
    expect(messages[0].content).toBe('Create me a random npc')
  })

  it('extracts assistant text messages', async () => {
    vi.mocked(readFile).mockResolvedValue(jsonl(
      {
        type: 'assistant',
        timestamp: '2026-06-17T09:01:00Z',
        message: {
          role: 'assistant',
          content: [{ type: 'text', text: 'Here is your NPC!' }],
        },
      },
    ))

    const messages = await loadCliHistory('test-session')
    expect(messages).toHaveLength(1)
    expect(messages[0]).toEqual(expect.objectContaining({
      role: 'assistant',
      content: 'Here is your NPC!',
    }))
  })

  it('extracts dm-tools tool calls but skips internal tools', async () => {
    vi.mocked(readFile).mockResolvedValue(jsonl(
      {
        type: 'assistant',
        timestamp: '2026-06-17T09:01:00Z',
        message: {
          role: 'assistant',
          content: [
            { type: 'tool_use', name: 'mcp__dm-tools__list_entities', input: { entityType: 'npc' } },
            { type: 'tool_use', name: 'ToolSearch', input: { query: 'something' } },
          ],
        },
      },
    ))

    const messages = await loadCliHistory('test-session')
    expect(messages).toHaveLength(1)
    expect(messages[0].role).toBe('tool')
    expect(messages[0].content).toBe('Using list_entities')
  })

  it('extracts proposal tool calls with entity info', async () => {
    vi.mocked(readFile).mockResolvedValue(jsonl(
      {
        type: 'assistant',
        timestamp: '2026-06-17T09:01:00Z',
        message: {
          role: 'assistant',
          content: [
            { type: 'tool_use', name: 'mcp__dm-tools__propose_entity_update', input: { entityType: 'npc', slug: 'bob' } },
          ],
        },
      },
    ))

    const messages = await loadCliHistory('test-session')
    expect(messages).toHaveLength(1)
    expect(messages[0].content).toBe('Proposing changes to npc/bob')
  })

  it('skips non-enqueue queue operations', async () => {
    vi.mocked(readFile).mockResolvedValue(jsonl(
      { type: 'queue-operation', operation: 'dequeue', timestamp: '2026-06-17T09:00:00Z' },
    ))

    const messages = await loadCliHistory('test-session')
    expect(messages).toHaveLength(0)
  })

  it('extracts proposal messages from tool results', async () => {
    vi.mocked(readFile).mockResolvedValue(jsonl(
      {
        type: 'assistant',
        timestamp: '2026-06-17T09:01:00Z',
        message: {
          role: 'assistant',
          content: [
            { type: 'tool_use', id: 'tool_123', name: 'mcp__dm-tools__propose_entity_update', input: { entityType: 'npc', slug: 'bob' } },
          ],
        },
      },
      {
        type: 'user',
        timestamp: '2026-06-17T09:01:01Z',
        message: {
          role: 'user',
          content: [
            { type: 'tool_result', tool_use_id: 'tool_123', content: [{ type: 'text', text: 'Proposal #7 created for npc/bob. The DM will review your changes in the UI.' }] },
          ],
        },
      },
    ))

    const messages = await loadCliHistory('test-session')
    expect(messages).toHaveLength(2)
    expect(messages[0].role).toBe('tool')
    expect(messages[1]).toEqual(expect.objectContaining({
      role: 'proposal',
      proposalId: 7,
    }))
  })

  it('extracts proposal messages from string tool results', async () => {
    vi.mocked(readFile).mockResolvedValue(jsonl(
      {
        type: 'assistant',
        timestamp: '2026-06-17T09:01:00Z',
        message: {
          role: 'assistant',
          content: [
            { type: 'tool_use', id: 'tool_456', name: 'mcp__dm-tools__propose_entity_update', input: { entityType: 'lore', slug: 'the-mood' } },
          ],
        },
      },
      {
        type: 'user',
        timestamp: '2026-06-17T09:01:01Z',
        message: {
          role: 'user',
          content: [
            { type: 'tool_result', tool_use_id: 'tool_456', content: 'Proposal #8 created for lore/the-mood. The DM will review your changes in the UI.' },
          ],
        },
      },
    ))

    const messages = await loadCliHistory('test-session')
    expect(messages[1]).toEqual(expect.objectContaining({
      role: 'proposal',
      proposalId: 8,
    }))
  })

  it('returns empty for non-existent session file', async () => {
    const { existsSync } = await import('fs')
    vi.mocked(existsSync).mockReturnValue(false)

    const messages = await loadCliHistory('nonexistent')
    expect(messages).toHaveLength(0)

    vi.mocked(existsSync).mockReturnValue(true)
  })
})
