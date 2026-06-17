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

      const fetched = aiDb.getConversation(convo.id)
      expect(fetched).toEqual(convo)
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
