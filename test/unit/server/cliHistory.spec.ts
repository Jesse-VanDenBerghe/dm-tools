import { describe, it, expect, vi } from 'vitest'

vi.mock('fs/promises', () => ({
  readFile: vi.fn(),
}))
vi.mock('fs', () => ({
  existsSync: vi.fn(() => true),
  readdirSync: vi.fn(() => ['-quill-project']),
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

  it('skips the CLI\'s own queued task notifications', async () => {
    vi.mocked(readFile).mockResolvedValue(jsonl(
      { type: 'queue-operation', operation: 'enqueue', timestamp: '2026-06-17T09:00:00Z', content: '<task-notification>\nA hook was skipped.\n</task-notification>' },
      { type: 'queue-operation', operation: 'enqueue', timestamp: '2026-06-17T09:00:01Z', content: 'Can you do the same for Kolbeinn?' },
    ))
    expect((await loadCliHistory('test-session')).map(m => m.content)).toEqual(['Can you do the same for Kolbeinn?'])
  })

  it('reads prompts the CLI stores as user entries, without the appended party and wikilink note', async () => {
    const prompt = 'You are a tabletop RPG assistant.\n\nWhen proposing changes to entities, always use the propose_entity_update tool.\n\nContext:\n\n## Session Timeline\n[08:45 PM] Pink\n\n## Party\n- Barnacle, Rogue\n- Khari Nix, Guardian\n\nIMPORTANT: When writing wikilinks in entity bodies, use names.'
    vi.mocked(readFile).mockResolvedValue(jsonl(
      { type: 'queue-operation', operation: 'enqueue', timestamp: '2026-06-17T09:00:00Z', content: '' },
      { type: 'user', timestamp: '2026-06-17T09:00:00Z', message: { role: 'user', content: prompt } },
      { type: 'user', isMeta: true, timestamp: '2026-06-17T09:00:01Z', message: { role: 'user', content: 'Caveat: meta' } },
      { type: 'user', timestamp: '2026-06-17T09:00:02Z', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'x', content: 'ok' }] } },
    ))
    expect((await loadCliHistory('test-session')).map(m => [m.role, m.content])).toEqual([['user', 'Context:\n\n## Session Timeline\n[08:45 PM] Pink']])
  })

  it('takes a plain message whole, minus the attachment line', async () => {
    vi.mocked(readFile).mockResolvedValue(jsonl(
      { type: 'user', timestamp: '2026-06-17T09:00:00Z', message: { role: 'user', content: 'Make a wolf.\nGive it a howl.\n\n[Attached image: "wolf.png" at /tmp/x.png (upload ID: abc). You can reference this ID.]' } },
    ))
    expect((await loadCliHistory('test-session')).map(m => m.content)).toEqual(['Make a wolf.\nGive it a howl.'])
  })

  it('hides the mention and attachment lines', async () => {
    vi.mocked(readFile).mockResolvedValue(jsonl(
      { type: 'user', timestamp: '2026-06-17T09:00:00Z', message: { role: 'user', content: 'What does @Thorbjörg want?\n\n[Mentioned: Thorbjörg (npc thorbjorg)]\n\n[Attached image: "a.png" at /tmp/a.png (upload ID: x). You can reference this ID.]' } },
    ))
    expect((await loadCliHistory('test-session')).map(m => m.content)).toEqual(['What does @Thorbjörg want?'])
  })

  it('strips <quill-context> blocks standalone and alongside attachments', async () => {
    vi.mocked(readFile).mockResolvedValue(jsonl(
      {
        type: 'user',
        timestamp: '2026-06-17T09:00:00Z',
        message: {
          role: 'user',
          content: 'Flesh out @Pink\n\n<quill-context>\n### [Mentioned] Pink (npc/pink)\nPony\n</quill-context>',
        },
      },
      {
        type: 'user',
        timestamp: '2026-06-17T09:00:01Z',
        message: {
          role: 'user',
          content: 'Describe this place\n\n[Attached image: "map.png" at /tmp/map.png (upload ID: x). You can reference this ID.]\n\n<quill-context>\n### [Viewing] Camp (location/camp)\nWarm spring\n</quill-context>',
        },
      },
    ))
    expect((await loadCliHistory('test-session')).map(m => m.content)).toEqual([
      'Flesh out @Pink',
      'Describe this place',
    ])
  })

  it('shows a prompt logged both as enqueue and as a user entry once', async () => {
    const prompt = 'When proposing changes to entities, always use the propose_entity_update tool.\n\nMake a wolf'
    vi.mocked(readFile).mockResolvedValue(jsonl(
      { type: 'queue-operation', operation: 'enqueue', timestamp: '2026-06-17T09:00:00Z', content: prompt },
      { type: 'user', timestamp: '2026-06-17T09:00:00Z', message: { role: 'user', content: prompt } },
    ))
    expect((await loadCliHistory('test-session')).map(m => m.content)).toEqual(['Make a wolf'])
  })

  it('shows a proposal card for stat block proposals too', async () => {
    vi.mocked(readFile).mockResolvedValue(jsonl(
      { type: 'assistant', timestamp: '2026-06-17T09:01:00Z', message: { role: 'assistant', content: [{ type: 'tool_use', id: 't1', name: 'mcp__dm-tools__propose_stat_block', input: { kind: 'npc', slug: 'kolbeinn' } }] } },
      { type: 'user', timestamp: '2026-06-17T09:01:01Z', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: 'Proposal #28 created for the npc stat block "Kolbeinn".' }] } },
    ))
    const messages = await loadCliHistory('test-session')
    expect(messages.map(m => [m.role, m.content])).toEqual([['tool', 'Proposing changes to npc/kolbeinn'], ['proposal', '']])
    expect(messages[1]!.proposalId).toBe(28)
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
