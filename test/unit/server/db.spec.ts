import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { createDatabase, type Database } from '~/server/utils/db'

describe('Database', () => {
  let db: Database

  beforeEach(() => {
    db = createDatabase(':memory:')
  })

  afterEach(() => {
    db.close()
  })

  describe('sessions table', () => {
    it('creates a session', () => {
      const result = db.createSession({ vaultSessionSlug: 'session-001', phase: 'prep' })
      expect(result.id).toBeDefined()
      expect(result.phase).toBe('prep')
    })

    it('transitions session phase', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'prep' })
      db.updateSessionPhase(session.id, 'run')
      const updated = db.getSession(session.id)
      expect(updated!.phase).toBe('run')
    })

    it('lists sessions', () => {
      db.createSession({ vaultSessionSlug: 'session-001', phase: 'prep' })
      db.createSession({ vaultSessionSlug: 'session-002', phase: 'prep' })
      const sessions = db.listSessions()
      expect(sessions).toHaveLength(2)
    })
  })

  describe('combatants table', () => {
    it('adds combatants to a session', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'run' })
      db.addCombatant(session.id, { name: 'Goblin', initiative: 15, maxHp: 30, currentHp: 30, isPlayer: false })
      db.addCombatant(session.id, { name: 'Fighter', initiative: 18, maxHp: 52, currentHp: 52, isPlayer: true })

      const combatants = db.getCombatants(session.id)
      expect(combatants).toHaveLength(2)
      expect(combatants[0].name).toBe('Fighter')
      expect(combatants[1].name).toBe('Goblin')
    })

    it('updates combatant HP', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'run' })
      const combatant = db.addCombatant(session.id, { name: 'Goblin', initiative: 15, maxHp: 30, currentHp: 30, isPlayer: false })
      db.updateCombatant(combatant.id, { currentHp: 12 })

      const updated = db.getCombatants(session.id)
      expect(updated[0].currentHp).toBe(12)
    })

    it('updates combatant conditions', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'run' })
      const combatant = db.addCombatant(session.id, { name: 'Goblin', initiative: 15, maxHp: 30, currentHp: 30, isPlayer: false })
      db.updateCombatant(combatant.id, { conditions: 'prone,poisoned' })

      const updated = db.getCombatants(session.id)
      expect(updated[0].conditions).toBe('prone,poisoned')
    })

    it('removes a combatant', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'run' })
      const combatant = db.addCombatant(session.id, { name: 'Goblin', initiative: 15, maxHp: 30, currentHp: 30, isPlayer: false })
      db.removeCombatant(combatant.id)

      const combatants = db.getCombatants(session.id)
      expect(combatants).toHaveLength(0)
    })
  })

  describe('combat state', () => {
    it('tracks current round and turn', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'run' })
      db.startCombat(session.id)

      const state = db.getCombatState(session.id)
      expect(state!.round).toBe(1)
      expect(state!.turnIndex).toBe(0)
      expect(state!.active).toBe(true)
    })

    it('advances turn', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'run' })
      db.addCombatant(session.id, { name: 'A', initiative: 20, maxHp: 10, currentHp: 10, isPlayer: true })
      db.addCombatant(session.id, { name: 'B', initiative: 10, maxHp: 10, currentHp: 10, isPlayer: false })
      db.startCombat(session.id)

      db.advanceTurn(session.id)
      const state = db.getCombatState(session.id)
      expect(state!.turnIndex).toBe(1)

      db.advanceTurn(session.id)
      const state2 = db.getCombatState(session.id)
      expect(state2!.round).toBe(2)
      expect(state2!.turnIndex).toBe(0)
    })

    it('ends combat', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'run' })
      db.startCombat(session.id)
      db.endCombat(session.id)

      const state = db.getCombatState(session.id)
      expect(state!.active).toBe(false)
    })
  })

  describe('timeline events', () => {
    it('adds and retrieves timeline events', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'run' })
      db.addTimelineEvent(session.id, { eventType: 'npc_met', content: 'Met Maren', entityRef: 'maren' })
      db.addTimelineEvent(session.id, { eventType: 'note', content: 'Good RP moment' })

      const events = db.getTimelineEvents(session.id)
      expect(events).toHaveLength(2)
      expect(events[0].eventType).toBe('npc_met')
      expect(events[1].eventType).toBe('note')
    })
  })

  describe('situations table', () => {
    it('adds and retrieves situations', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'prep' })
      db.addSituation(session.id, { name: 'Goblin Ambush', description: 'Goblins attack', situationType: 'combat' })
      db.addSituation(session.id, { name: 'Tavern Talk', description: 'NPC conversation', situationType: 'roleplay' })

      const situations = db.getSituations(session.id)
      expect(situations).toHaveLength(2)
    })

    it('updates a situation', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'prep' })
      const sit = db.addSituation(session.id, { name: 'Ambush', situationType: 'combat' })
      db.updateSituation(sit.id, { status: 'active' })

      const situations = db.getSituations(session.id)
      expect(situations[0].status).toBe('active')
    })

    it('deletes a situation', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'prep' })
      const sit = db.addSituation(session.id, { name: 'Ambush' })
      db.deleteSituation(sit.id)

      const situations = db.getSituations(session.id)
      expect(situations).toHaveLength(0)
    })
  })

  describe('threads table', () => {
    it('adds and retrieves threads', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'prep' })
      db.addThread(session.id, { description: 'Find the sword', priority: 'urgent' })

      const threads = db.getThreads(session.id)
      expect(threads).toHaveLength(1)
      expect(threads[0].priority).toBe('urgent')
    })

    it('updates a thread', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'prep' })
      const thread = db.addThread(session.id, { description: 'Find the sword' })
      db.updateThread(thread.id, { status: 'resolved' })

      const threads = db.getThreads(session.id)
      expect(threads[0].status).toBe('resolved')
    })
  })
})
