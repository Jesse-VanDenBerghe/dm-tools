// test/unit/server/aiDb.spec.ts
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import BetterSqlite3 from 'better-sqlite3'
import { createAiTables, type AiDatabase } from '~/server/utils/aiDb'

describe('AI Database', () => {
  let sqlite: BetterSqlite3.Database
  let aiDb: AiDatabase

  beforeEach(() => {
    sqlite = new BetterSqlite3(':memory:')
    sqlite.pragma('journal_mode = WAL')
    aiDb = createAiTables(sqlite)
  })

  afterEach(() => {
    sqlite.close()
  })

  describe('conversations', () => {
    it('creates and retrieves a conversation', () => {
      const convo = aiDb.createConversation({ cliSessionId: 'session-abc', label: 'Session 5 prep' })
      expect(convo.id).toBeDefined()
      expect(convo.cliSessionId).toBe('session-abc')
      expect(convo.label).toBe('Session 5 prep')
      expect(convo.provider).toBe('claude')

      const fetched = aiDb.getConversation(convo.id)
      expect(fetched).toEqual(convo)
    })

    it('creates and updates an agy conversation, maps legacy gemini to agy, and migrates legacy tables', () => {
      const agyConvo = aiDb.createConversation({ cliSessionId: '', label: 'Agy chat', provider: 'agy' })
      expect(agyConvo.provider).toBe('agy')

      aiDb.addMessage({ conversationId: agyConvo.id, role: 'user', content: 'List NPCs', timestamp: '2026-12-03T10:00:00Z' })
      aiDb.addMessage({ conversationId: agyConvo.id, role: 'tool', content: 'Using list_entities', tool: 'list_entities', args: { entityType: 'npc' }, timestamp: '2026-12-03T10:00:01Z' })
      aiDb.addMessage({ conversationId: agyConvo.id, role: 'proposal', content: '', proposalId: 12, timestamp: '2026-12-03T10:00:02Z' })
      const beatPayload = { action: 'update' as const, kind: 'beat' as const, sceneSlug: 'scene-4', before: { id: 2, description: 'Old' }, after: { id: 2, description: 'New' } }
      aiDb.addMessage({ conversationId: agyConvo.id, role: 'beat_change', content: '', args: beatPayload as unknown as Record<string, unknown>, timestamp: '2026-12-03T10:00:02Z' })
      aiDb.addMessage({ conversationId: agyConvo.id, role: 'assistant', content: 'Done!', timestamp: '2026-12-03T10:00:03Z' })

      expect(aiDb.listMessages(agyConvo.id)).toEqual([
        { role: 'user', content: 'List NPCs', timestamp: '2026-12-03T10:00:00Z' },
        { role: 'tool', content: 'Using list_entities', tool: 'list_entities', args: { entityType: 'npc' }, timestamp: '2026-12-03T10:00:01Z' },
        { role: 'proposal', content: '', proposalId: 12, timestamp: '2026-12-03T10:00:02Z' },
        { role: 'beat_change', content: '', args: beatPayload, beatChange: beatPayload, timestamp: '2026-12-03T10:00:02Z' },
        { role: 'assistant', content: 'Done!', timestamp: '2026-12-03T10:00:03Z' },
      ])

      aiDb.updateConversation(agyConvo.id, { provider: 'claude', cliSessionId: 'c-1' })
      expect(aiDb.getConversation(agyConvo.id)).toEqual(expect.objectContaining({
        provider: 'claude',
        cliSessionId: 'c-1',
      }))

      aiDb.deleteConversation(agyConvo.id)
      expect(aiDb.listMessages(agyConvo.id)).toEqual([])

      const legacyDb = new BetterSqlite3(':memory:')
      legacyDb.exec(`
        CREATE TABLE ai_conversations (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          cli_session_id TEXT NOT NULL,
          label TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          last_used_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        INSERT INTO ai_conversations (cli_session_id, label) VALUES ('old-1', 'Legacy');
      `)
      const migrated = createAiTables(legacyDb)
      expect(migrated.listConversations()[0]?.provider).toBe('claude')
      legacyDb.exec(`INSERT INTO ai_conversations (cli_session_id, label, provider) VALUES ('gem-1', 'Old Gemini', 'gemini')`)
      expect(migrated.listConversations().find(c => c.label === 'Old Gemini')?.provider).toBe('agy')
      legacyDb.close()
    })

    it('lists conversations ordered by last_used_at desc', () => {
      const a = aiDb.createConversation({ cliSessionId: 's1', label: 'First' })
      const b = aiDb.createConversation({ cliSessionId: 's2', label: 'Second' })
      aiDb.touchConversation(a.id)
      const list = aiDb.listConversations()
      expect(list[0].id).toBe(a.id)
      expect(list[1].id).toBe(b.id)
    })

    it('updates conversation label', () => {
      const convo = aiDb.createConversation({ cliSessionId: 's1', label: 'Old' })
      aiDb.updateConversation(convo.id, { label: 'New' })
      expect(aiDb.getConversation(convo.id)!.label).toBe('New')
    })

    it('deletes a conversation and its proposals', () => {
      const convo = aiDb.createConversation({ cliSessionId: 's1', label: 'Test' })
      aiDb.createProposal({ conversationId: convo.id, entityType: 'npc', slug: 'bob', changes: '[]', reasoning: '' })
      aiDb.deleteConversation(convo.id)
      expect(aiDb.getConversation(convo.id)).toBeUndefined()
      expect(aiDb.listProposals({ conversationId: convo.id })).toHaveLength(0)
    })
  })

  describe('proposals', () => {
    it('creates and retrieves a proposal', () => {
      const convo = aiDb.createConversation({ cliSessionId: 's1', label: 'Test' })
      const changes = JSON.stringify([{ field: 'disposition', old: 'neutral', new: 'hostile' }])
      const proposal = aiDb.createProposal({
        conversationId: convo.id,
        entityType: 'npc',
        slug: 'grenna',
        changes,
        reasoning: 'She is angry',
      })
      expect(proposal.id).toBeDefined()
      expect(proposal.status).toBe('pending')
      expect(proposal.entityType).toBe('npc')
      expect(proposal.changes).toBe(changes)

      const fetched = aiDb.getProposal(proposal.id)
      expect(fetched).toEqual(proposal)
    })

    it('filters proposals by status', () => {
      const convo = aiDb.createConversation({ cliSessionId: 's1', label: 'Test' })
      aiDb.createProposal({ conversationId: convo.id, entityType: 'npc', slug: 'a', changes: '[]', reasoning: '' })
      const p2 = aiDb.createProposal({ conversationId: convo.id, entityType: 'npc', slug: 'b', changes: '[]', reasoning: '' })
      aiDb.resolveProposal(p2.id, 'accepted', '[]')

      expect(aiDb.listProposals({ status: 'pending' })).toHaveLength(1)
      expect(aiDb.listProposals({ status: 'accepted' })).toHaveLength(1)
    })

    it('creates a proposal without a conversation', () => {
      const proposal = aiDb.createProposal({
        conversationId: null,
        entityType: 'npc',
        slug: 'norris-blackthorn',
        changes: JSON.stringify([{ field: 'name', old: null, new: 'Norris Blackthorn' }]),
        reasoning: 'New NPC via MCP tool',
      })
      expect(proposal.id).toBeDefined()
      expect(proposal.conversationId).toBeNull()
      expect(proposal.slug).toBe('norris-blackthorn')
    })

    it('resolves a proposal', () => {
      const convo = aiDb.createConversation({ cliSessionId: 's1', label: 'Test' })
      const proposal = aiDb.createProposal({ conversationId: convo.id, entityType: 'npc', slug: 'a', changes: '[]', reasoning: '' })
      const resolved = JSON.stringify([{ field: 'name', decision: 'accepted', finalValue: 'Bob' }])
      aiDb.resolveProposal(proposal.id, 'partial', resolved)

      const fetched = aiDb.getProposal(proposal.id)!
      expect(fetched.status).toBe('partial')
      expect(fetched.resolvedChanges).toBe(resolved)
      expect(fetched.resolvedAt).toBeDefined()
    })
  })
})
