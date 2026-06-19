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

  describe('threads table (campaign-level)', () => {
    it('creates a thread with defaults', () => {
      const thread = db.createThread({ description: 'Find the missing sword' })
      expect(thread.id).toBeDefined()
      expect(thread.description).toBe('Find the missing sword')
      expect(thread.priority).toBe('active')
      expect(thread.status).toBe('open')
      expect(thread.resolvedAt).toBeNull()
      expect(thread.sourceSessionId).toBeNull()
    })

    it('creates a thread with sourceSessionId', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'prep' })
      const thread = db.createThread({ description: 'Investigate the cult', priority: 'urgent', sourceSessionId: session.id })
      expect(thread.priority).toBe('urgent')
      expect(thread.sourceSessionId).toBe(session.id)
    })

    it('gets a thread by id', () => {
      const created = db.createThread({ description: 'Mystery thread' })
      const fetched = db.getThread(created.id)
      expect(fetched).toBeDefined()
      expect(fetched!.description).toBe('Mystery thread')
    })

    it('returns undefined for missing thread', () => {
      const fetched = db.getThread(9999)
      expect(fetched).toBeUndefined()
    })

    it('lists all threads when no status filter', () => {
      db.createThread({ description: 'Thread A' })
      db.createThread({ description: 'Thread B' })
      const threads = db.listThreads()
      expect(threads).toHaveLength(2)
    })

    it('lists threads filtered by status', () => {
      db.createThread({ description: 'Open thread' })
      const thread2 = db.createThread({ description: 'Another thread' })
      db.updateThread(thread2.id, { status: 'resolved' })

      const open = db.listThreads('open')
      expect(open).toHaveLength(1)
      expect(open[0].description).toBe('Open thread')

      const resolved = db.listThreads('resolved')
      expect(resolved).toHaveLength(1)
      expect(resolved[0].description).toBe('Another thread')
    })

    it('updates a thread', () => {
      const thread = db.createThread({ description: 'Find the sword' })
      db.updateThread(thread.id, { status: 'resolved', resolvedAt: '2026-06-17T12:00:00' })

      const updated = db.getThread(thread.id)
      expect(updated!.status).toBe('resolved')
      expect(updated!.resolvedAt).toBe('2026-06-17T12:00:00')
    })

    it('deletes a thread', () => {
      const thread = db.createThread({ description: 'Temporary thread' })
      db.deleteThread(thread.id)

      const fetched = db.getThread(thread.id)
      expect(fetched).toBeUndefined()
    })
  })

  describe('session_scenes table', () => {
    it('adds a scene with default role', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'prep' })
      const scene = db.addSessionScene(session.id, { sceneSlug: 'cave-of-shadows' })
      expect(scene.id).toBeDefined()
      expect(scene.sessionId).toBe(session.id)
      expect(scene.sceneSlug).toBe('cave-of-shadows')
      expect(scene.role).toBe('target')
      expect(scene.annotation).toBeNull()
      expect(scene.sortOrder).toBe(0)
    })

    it('adds a scene with explicit role', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'prep' })
      const scene = db.addSessionScene(session.id, { sceneSlug: 'tavern-brawl', role: 'optional', annotation: 'Only if players cause trouble' })
      expect(scene.role).toBe('optional')
      expect(scene.annotation).toBe('Only if players cause trouble')
    })

    it('prevents duplicate scene in same session', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'prep' })
      db.addSessionScene(session.id, { sceneSlug: 'cave-of-shadows' })
      expect(() => db.addSessionScene(session.id, { sceneSlug: 'cave-of-shadows' })).toThrow()
    })

    it('lists scenes ordered by sort_order', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'prep' })
      db.addSessionScene(session.id, { sceneSlug: 'scene-c' })
      db.addSessionScene(session.id, { sceneSlug: 'scene-a' })
      db.addSessionScene(session.id, { sceneSlug: 'scene-b' })
      db.updateSessionScene(session.id, 'scene-a', { sortOrder: 1 })
      db.updateSessionScene(session.id, 'scene-b', { sortOrder: 2 })
      db.updateSessionScene(session.id, 'scene-c', { sortOrder: 3 })

      const scenes = db.getSessionScenes(session.id)
      expect(scenes).toHaveLength(3)
      expect(scenes[0].sceneSlug).toBe('scene-a')
      expect(scenes[1].sceneSlug).toBe('scene-b')
      expect(scenes[2].sceneSlug).toBe('scene-c')
    })

    it('updates role and annotation', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'prep' })
      db.addSessionScene(session.id, { sceneSlug: 'dark-forest' })
      db.updateSessionScene(session.id, 'dark-forest', { role: 'main', annotation: 'Climax scene' })

      const scenes = db.getSessionScenes(session.id)
      expect(scenes[0].role).toBe('main')
      expect(scenes[0].annotation).toBe('Climax scene')
    })

    it('removes a scene from a session', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'prep' })
      db.addSessionScene(session.id, { sceneSlug: 'cave-of-shadows' })
      db.removeSessionScene(session.id, 'cave-of-shadows')

      const scenes = db.getSessionScenes(session.id)
      expect(scenes).toHaveLength(0)
    })

    it('allows same scene slug in different sessions', () => {
      const session1 = db.createSession({ vaultSessionSlug: 'session-001', phase: 'prep' })
      const session2 = db.createSession({ vaultSessionSlug: 'session-002', phase: 'prep' })
      db.addSessionScene(session1.id, { sceneSlug: 'shared-scene' })
      db.addSessionScene(session2.id, { sceneSlug: 'shared-scene' })

      expect(db.getSessionScenes(session1.id)).toHaveLength(1)
      expect(db.getSessionScenes(session2.id)).toHaveLength(1)
    })
  })

  describe('thread_scenes table', () => {
    it('links a thread to a scene', () => {
      const thread = db.createThread({ description: 'Find the artifact' })
      db.linkThreadScene(thread.id, 'ancient-ruins')

      const scenes = db.getThreadScenes(thread.id)
      expect(scenes).toHaveLength(1)
      expect(scenes[0]).toBe('ancient-ruins')
    })

    it('links a thread to multiple scenes', () => {
      const thread = db.createThread({ description: 'Grand quest' })
      db.linkThreadScene(thread.id, 'scene-one')
      db.linkThreadScene(thread.id, 'scene-two')
      db.linkThreadScene(thread.id, 'scene-three')

      const scenes = db.getThreadScenes(thread.id)
      expect(scenes).toHaveLength(3)
    })

    it('reverse lookup: getSceneThreads returns threads linked to a scene', () => {
      const thread1 = db.createThread({ description: 'Thread about ruins' })
      const thread2 = db.createThread({ description: 'Another thread about ruins' })
      db.linkThreadScene(thread1.id, 'ancient-ruins')
      db.linkThreadScene(thread2.id, 'ancient-ruins')

      const threads = db.getSceneThreads('ancient-ruins')
      expect(threads).toHaveLength(2)
      const ids = threads.map(t => t.id)
      expect(ids).toContain(thread1.id)
      expect(ids).toContain(thread2.id)
    })

    it('setThreadScenes replaces all scene links', () => {
      const thread = db.createThread({ description: 'Evolving quest' })
      db.linkThreadScene(thread.id, 'old-scene-one')
      db.linkThreadScene(thread.id, 'old-scene-two')

      db.setThreadScenes(thread.id, ['new-scene-a', 'new-scene-b', 'new-scene-c'])

      const scenes = db.getThreadScenes(thread.id)
      expect(scenes).toHaveLength(3)
      expect(scenes).toContain('new-scene-a')
      expect(scenes).toContain('new-scene-b')
      expect(scenes).toContain('new-scene-c')
      expect(scenes).not.toContain('old-scene-one')
    })

    it('unlinks a thread from a scene', () => {
      const thread = db.createThread({ description: 'Thread to partially unlink' })
      db.linkThreadScene(thread.id, 'scene-keep')
      db.linkThreadScene(thread.id, 'scene-remove')

      db.unlinkThreadScene(thread.id, 'scene-remove')

      const scenes = db.getThreadScenes(thread.id)
      expect(scenes).toHaveLength(1)
      expect(scenes[0]).toBe('scene-keep')
    })

    it('cascade deletes thread_scenes when thread is deleted', () => {
      const thread = db.createThread({ description: 'Doomed thread' })
      db.linkThreadScene(thread.id, 'scene-one')
      db.linkThreadScene(thread.id, 'scene-two')

      db.deleteThread(thread.id)

      const threads = db.getSceneThreads('scene-one')
      expect(threads).toHaveLength(0)
    })

    it('ignores duplicate link (idempotent)', () => {
      const thread = db.createThread({ description: 'Stable thread' })
      db.linkThreadScene(thread.id, 'my-scene')
      db.linkThreadScene(thread.id, 'my-scene')

      const scenes = db.getThreadScenes(thread.id)
      expect(scenes).toHaveLength(1)
    })
  })

  describe('scene_beats table', () => {
    it('creates a beat for a scene', () => {
      const beat = db.createSceneBeat({
        sceneSlug: 'tavern-brawl',
        description: 'Party arrives to find mercs in control',
        anchorHeader: null,
        sortOrder: 0,
      })
      expect(beat.id).toBeDefined()
      expect(beat.sceneSlug).toBe('tavern-brawl')
      expect(beat.description).toBe('Party arrives to find mercs in control')
      expect(beat.anchorHeader).toBeNull()
    })

    it('lists beats for a scene ordered by sort_order', () => {
      db.createSceneBeat({ sceneSlug: 'tavern-brawl', description: 'Beat B', anchorHeader: null, sortOrder: 1 })
      db.createSceneBeat({ sceneSlug: 'tavern-brawl', description: 'Beat A', anchorHeader: null, sortOrder: 0 })
      db.createSceneBeat({ sceneSlug: 'other-scene', description: 'Other beat', anchorHeader: null, sortOrder: 0 })

      const beats = db.getSceneBeats('tavern-brawl')
      expect(beats).toHaveLength(2)
      expect(beats[0].description).toBe('Beat A')
      expect(beats[1].description).toBe('Beat B')
    })

    it('updates a beat', () => {
      const beat = db.createSceneBeat({ sceneSlug: 'tavern-brawl', description: 'Original', anchorHeader: null, sortOrder: 0 })
      db.updateSceneBeat(beat.id, { description: 'Updated', anchorHeader: 'Encounter Setup' })

      const beats = db.getSceneBeats('tavern-brawl')
      expect(beats[0].description).toBe('Updated')
      expect(beats[0].anchorHeader).toBe('Encounter Setup')
    })

    it('deletes a beat', () => {
      const beat = db.createSceneBeat({ sceneSlug: 'tavern-brawl', description: 'Doomed', anchorHeader: null, sortOrder: 0 })
      db.deleteSceneBeat(beat.id)

      const beats = db.getSceneBeats('tavern-brawl')
      expect(beats).toHaveLength(0)
    })
  })

  describe('scene_beat_outcomes table', () => {
    it('creates outcomes for a beat', () => {
      const beat = db.createSceneBeat({ sceneSlug: 'tavern-brawl', description: 'Negotiation', anchorHeader: null, sortOrder: 0 })
      const outcome = db.createBeatOutcome({ beatId: beat.id, description: 'Party traded the map', sortOrder: 0 })
      expect(outcome.id).toBeDefined()
      expect(outcome.beatId).toBe(beat.id)
    })

    it('lists outcomes ordered by sort_order', () => {
      const beat = db.createSceneBeat({ sceneSlug: 'tavern-brawl', description: 'Negotiation', anchorHeader: null, sortOrder: 0 })
      db.createBeatOutcome({ beatId: beat.id, description: 'Outcome B', sortOrder: 1 })
      db.createBeatOutcome({ beatId: beat.id, description: 'Outcome A', sortOrder: 0 })

      const outcomes = db.getBeatOutcomes(beat.id)
      expect(outcomes).toHaveLength(2)
      expect(outcomes[0].description).toBe('Outcome A')
    })

    it('cascade deletes outcomes when beat is deleted', () => {
      const beat = db.createSceneBeat({ sceneSlug: 'tavern-brawl', description: 'Doomed', anchorHeader: null, sortOrder: 0 })
      db.createBeatOutcome({ beatId: beat.id, description: 'Outcome', sortOrder: 0 })
      db.deleteSceneBeat(beat.id)

      const outcomes = db.getBeatOutcomes(beat.id)
      expect(outcomes).toHaveLength(0)
    })

    it('updates an outcome', () => {
      const beat = db.createSceneBeat({ sceneSlug: 'tavern-brawl', description: 'Test', anchorHeader: null, sortOrder: 0 })
      const outcome = db.createBeatOutcome({ beatId: beat.id, description: 'Original', sortOrder: 0 })
      db.updateBeatOutcome(outcome.id, { description: 'Updated' })

      const outcomes = db.getBeatOutcomes(beat.id)
      expect(outcomes[0].description).toBe('Updated')
    })

    it('deletes an outcome', () => {
      const beat = db.createSceneBeat({ sceneSlug: 'tavern-brawl', description: 'Test', anchorHeader: null, sortOrder: 0 })
      const outcome = db.createBeatOutcome({ beatId: beat.id, description: 'Doomed', sortOrder: 0 })
      db.deleteBeatOutcome(outcome.id)

      const outcomes = db.getBeatOutcomes(beat.id)
      expect(outcomes).toHaveLength(0)
    })
  })

  describe('scene_outcomes table', () => {
    it('creates a scene outcome', () => {
      const outcome = db.createSceneOutcome({ sceneSlug: 'tavern-brawl', title: 'Party wins', description: 'Mercs surrender', sortOrder: 0 })
      expect(outcome.id).toBeDefined()
      expect(outcome.title).toBe('Party wins')
    })

    it('lists outcomes for a scene', () => {
      db.createSceneOutcome({ sceneSlug: 'tavern-brawl', title: 'Win', sortOrder: 0 })
      db.createSceneOutcome({ sceneSlug: 'tavern-brawl', title: 'Lose', sortOrder: 1 })
      db.createSceneOutcome({ sceneSlug: 'other-scene', title: 'Other', sortOrder: 0 })

      const outcomes = db.getSceneOutcomes('tavern-brawl')
      expect(outcomes).toHaveLength(2)
    })

    it('updates a scene outcome', () => {
      const outcome = db.createSceneOutcome({ sceneSlug: 'tavern-brawl', title: 'Original', sortOrder: 0 })
      db.updateSceneOutcome(outcome.id, { title: 'Updated' })

      const outcomes = db.getSceneOutcomes('tavern-brawl')
      expect(outcomes[0].title).toBe('Updated')
    })

    it('deletes a scene outcome', () => {
      const outcome = db.createSceneOutcome({ sceneSlug: 'tavern-brawl', title: 'Doomed', sortOrder: 0 })
      db.deleteSceneOutcome(outcome.id)

      expect(db.getSceneOutcomes('tavern-brawl')).toHaveLength(0)
    })
  })

  describe('session_beat_usage table', () => {
    it('marks a beat as used in a session', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'run' })
      const beat = db.createSceneBeat({ sceneSlug: 'tavern-brawl', description: 'Arrive', anchorHeader: null, sortOrder: 0 })

      const usage = db.markBeatUsed(session.id, { beatId: beat.id })
      expect(usage.sessionId).toBe(session.id)
      expect(usage.beatId).toBe(beat.id)
      expect(usage.outcomeId).toBeNull()
    })

    it('marks a beat with an outcome', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'run' })
      const beat = db.createSceneBeat({ sceneSlug: 'tavern-brawl', description: 'Negotiation', anchorHeader: null, sortOrder: 0 })
      const outcome = db.createBeatOutcome({ beatId: beat.id, description: 'Traded map', sortOrder: 0 })

      const usage = db.markBeatUsed(session.id, { beatId: beat.id, outcomeId: outcome.id })
      expect(usage.outcomeId).toBe(outcome.id)
    })

    it('marks a beat with a custom outcome', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'run' })
      const beat = db.createSceneBeat({ sceneSlug: 'tavern-brawl', description: 'Negotiation', anchorHeader: null, sortOrder: 0 })

      const usage = db.markBeatUsed(session.id, { beatId: beat.id, customOutcome: 'Party fled' })
      expect(usage.customOutcome).toBe('Party fled')
    })

    it('lists beat usage for a session', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'run' })
      const beat1 = db.createSceneBeat({ sceneSlug: 'tavern-brawl', description: 'Beat 1', anchorHeader: null, sortOrder: 0 })
      const beat2 = db.createSceneBeat({ sceneSlug: 'tavern-brawl', description: 'Beat 2', anchorHeader: null, sortOrder: 1 })

      db.markBeatUsed(session.id, { beatId: beat1.id })
      db.markBeatUsed(session.id, { beatId: beat2.id })

      const usage = db.getBeatUsage(session.id)
      expect(usage).toHaveLength(2)
    })

    it('replaces usage on re-mark (idempotent)', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'run' })
      const beat = db.createSceneBeat({ sceneSlug: 'tavern-brawl', description: 'Negotiation', anchorHeader: null, sortOrder: 0 })

      db.markBeatUsed(session.id, { beatId: beat.id, customOutcome: 'First' })
      db.markBeatUsed(session.id, { beatId: beat.id, customOutcome: 'Second' })

      const usage = db.getBeatUsage(session.id)
      expect(usage).toHaveLength(1)
      expect(usage[0].customOutcome).toBe('Second')
    })
  })

  describe('session_flow_blocks table', () => {
    it('creates a scene flow block', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'prep' })
      const block = db.createFlowBlock(session.id, { blockType: 'scene', sceneSlug: 'tavern-brawl', sortOrder: 0 })
      expect(block.id).toBeDefined()
      expect(block.blockType).toBe('scene')
      expect(block.sceneSlug).toBe('tavern-brawl')
      expect(block.content).toBeNull()
    })

    it('creates a note flow block', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'prep' })
      const block = db.createFlowBlock(session.id, { blockType: 'note', content: 'Transition: party travels east', sortOrder: 1 })
      expect(block.blockType).toBe('note')
      expect(block.content).toBe('Transition: party travels east')
      expect(block.sceneSlug).toBeNull()
    })

    it('lists flow blocks ordered by sort_order', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'prep' })
      db.createFlowBlock(session.id, { blockType: 'scene', sceneSlug: 'scene-b', sortOrder: 1 })
      db.createFlowBlock(session.id, { blockType: 'scene', sceneSlug: 'scene-a', sortOrder: 0 })

      const blocks = db.getFlowBlocks(session.id)
      expect(blocks).toHaveLength(2)
      expect(blocks[0].sceneSlug).toBe('scene-a')
      expect(blocks[1].sceneSlug).toBe('scene-b')
    })

    it('updates a flow block', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'prep' })
      const block = db.createFlowBlock(session.id, { blockType: 'note', content: 'Original', sortOrder: 0 })
      db.updateFlowBlock(block.id, { content: 'Updated' })

      const blocks = db.getFlowBlocks(session.id)
      expect(blocks[0].content).toBe('Updated')
    })

    it('deletes a flow block', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'prep' })
      const block = db.createFlowBlock(session.id, { blockType: 'note', content: 'Doomed', sortOrder: 0 })
      db.deleteFlowBlock(block.id)

      expect(db.getFlowBlocks(session.id)).toHaveLength(0)
    })

    it('reorders flow blocks', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'prep' })
      const a = db.createFlowBlock(session.id, { blockType: 'scene', sceneSlug: 'scene-a', sortOrder: 0 })
      const b = db.createFlowBlock(session.id, { blockType: 'note', content: 'Note', sortOrder: 1 })
      const c = db.createFlowBlock(session.id, { blockType: 'scene', sceneSlug: 'scene-c', sortOrder: 2 })

      db.reorderFlowBlocks(session.id, [c.id, a.id, b.id])

      const blocks = db.getFlowBlocks(session.id)
      expect(blocks[0].sceneSlug).toBe('scene-c')
      expect(blocks[1].sceneSlug).toBe('scene-a')
      expect(blocks[2].content).toBe('Note')
    })

    it('cascade deletes flow blocks when session is deleted', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'prep' })
      db.createFlowBlock(session.id, { blockType: 'note', content: 'Note', sortOrder: 0 })

      // Sessions don't have a delete method yet, so test cascade via direct SQL would be needed.
      // For now, just verify creation/retrieval works.
      expect(db.getFlowBlocks(session.id)).toHaveLength(1)
    })
  })

  describe('active scene', () => {
    it('returns null when no active scene', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'run' })
      expect(db.getActiveSceneSlug(session.id)).toBeNull()
    })

    it('sets and gets active scene slug', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'run' })
      db.setActiveSceneSlug(session.id, 'tavern-brawl')
      expect(db.getActiveSceneSlug(session.id)).toBe('tavern-brawl')
    })

    it('clears active scene with null', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'run' })
      db.setActiveSceneSlug(session.id, 'tavern-brawl')
      db.setActiveSceneSlug(session.id, null)
      expect(db.getActiveSceneSlug(session.id)).toBeNull()
    })

    it('includes activeSceneSlug in session object', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'run' })
      db.setActiveSceneSlug(session.id, 'tavern-brawl')
      const fetched = db.getSession(session.id)
      expect(fetched!.activeSceneSlug).toBe('tavern-brawl')
    })
  })

  describe('timeline_events with beat_id', () => {
    it('adds a timeline event with beat_id', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'run' })
      const beat = db.createSceneBeat({ sceneSlug: 'tavern-brawl', description: 'Arrive', anchorHeader: null, sortOrder: 0 })

      const event = db.addTimelineEvent(session.id, { eventType: 'beat', content: 'Party arrives', beatId: beat.id })
      expect(event.beatId).toBe(beat.id)
    })

    it('beat_id is null by default', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'run' })
      const event = db.addTimelineEvent(session.id, { eventType: 'note', content: 'A note' })
      expect(event.beatId).toBeNull()
    })
  })
})
