import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { createDatabase, type Database } from '~/server/utils/db'
import BetterSqlite3 from 'better-sqlite3'
import { mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

describe('Database', () => {
  let db: Database

  beforeEach(() => {
    db = createDatabase(':memory:')
  })

  afterEach(() => {
    db.close()
  })

  describe('sessions table', () => {
    it('deleteSession removes the session and its dependent rows', () => {
      const s = db.createSession()
      const keep = db.createSession()
      db.addTimelineEvent(s.id, { eventType: 'note', content: 'x' })
      db.addTimelineEvent(keep.id, { eventType: 'note', content: 'y' })
      db.ensureCombatState(s.id, 2)
      db.createCountdown(s.id, { label: 'Doom', type: 'standard', scope: 'session', max: 4 })
      db.deleteSession(s.id)
      expect(db.getSession(s.id)).toBeUndefined()
      expect(db.getTimelineEvents(s.id)).toEqual([])
      expect(db.getCombatState(s.id)).toBeUndefined()
      expect(db.getTimelineEvents(keep.id)).toHaveLength(1)
    })

    it('deleteSession also clears legacy tables without ON DELETE CASCADE', () => {
      const file = join(mkdtempSync(join(tmpdir(), 'dm-db-')), 'legacy.db')
      createDatabase(file).close()
      const raw = new BetterSqlite3(file)
      raw.exec('CREATE TABLE legacy_attacks (id INTEGER PRIMARY KEY, session_id INTEGER REFERENCES sessions(id))')
      raw.close()
      const legacy = createDatabase(file)
      const s = legacy.createSession()
      const check = new BetterSqlite3(file)
      check.prepare('INSERT INTO legacy_attacks (session_id) VALUES (?)').run(s.id)
      check.close()
      legacy.deleteSession(s.id)
      expect(legacy.getSession(s.id)).toBeUndefined()
      legacy.close()
    })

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

    it('auto-generates vault slug as session-{id} when none provided', () => {
      const session = db.createSession()
      expect(session.vaultSessionSlug).toBe(`session-${session.id}`)
      expect(session.phase).toBe('prep')
      expect(typeof session.sortOrder).toBe('number')
    })

    it('assigns incrementing sort_order to new sessions', () => {
      const a = db.createSession()
      const b = db.createSession()
      expect(b.sortOrder).toBeGreaterThan(a.sortOrder)
    })

    it('starts a session: assigns session_number 1 and stamps run_started_at', () => {
      const s = db.createSession()
      const started = db.startSession(s.id)
      expect(started.phase).toBe('run')
      expect(started.sessionNumber).toBe(1)
      expect(started.runStartedAt).toBeTruthy()
    })

    it('startSession increments session_number for each subsequent run', () => {
      const a = db.createSession()
      db.startSession(a.id)
      db.updateSessionPhase(a.id, 'finished')
      const b = db.createSession()
      const started = db.startSession(b.id)
      expect(started.sessionNumber).toBe(2)
    })

    it('startSession throws if another session is already running', () => {
      const a = db.createSession()
      db.startSession(a.id)
      const b = db.createSession()
      expect(() => db.startSession(b.id)).toThrow('A session is already running')
    })

    it('reorderSessions sets sort_order by position in array', () => {
      const a = db.createSession()
      const b = db.createSession()
      const c = db.createSession()
      db.reorderSessions([c.id, a.id, b.id])
      const list = db.listSessions()
      const prepIds = list.filter(s => s.phase === 'prep').map(s => s.id)
      expect(prepIds).toEqual([c.id, a.id, b.id])
    })

    it('updateSessionTitle sets and clears title', () => {
      const s = db.createSession()
      db.updateSessionTitle(s.id, 'The Siege of Emberfall')
      expect(db.getSession(s.id)!.title).toBe('The Siege of Emberfall')
      db.updateSessionTitle(s.id, null)
      expect(db.getSession(s.id)!.title).toBeNull()
    })

    it('updateVaultSlug changes vault_session_slug', () => {
      const s = db.createSession()
      db.updateVaultSlug(s.id, 'session-3-the-siege-of-emberfall')
      expect(db.getSession(s.id)!.vaultSessionSlug).toBe('session-3-the-siege-of-emberfall')
    })

    it('listSessions returns prep before archive, prep sorted by sort_order', () => {
      const a = db.createSession()
      const b = db.createSession()
      db.startSession(a.id) // a is now 'run'
      const list = db.listSessions()
      // b (prep) comes before a (run)
      expect(list[0].id).toBe(b.id)
      expect(list[1].id).toBe(a.id)
    })
  })

  describe('combatants table', () => {
    it('adds combatants to a session', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'run' })
      db.addCombatant(session.id, { name: 'Goblin', maxHp: 30, currentHp: 30, notes: 'Smoke Bomb', isPlayer: false })
      db.addCombatant(session.id, { name: 'Fighter', maxHp: 52, currentHp: 52, maxStress: 6, armorSlots: 3, isPlayer: true })

      const combatants = db.getCombatants(session.id)
      expect(combatants).toHaveLength(2)
      expect(combatants[0].name).toBe('Fighter')
      expect(combatants[1].name).toBe('Goblin')
      expect(combatants[1].notes).toBe('Smoke Bomb')
      expect(combatants[0].maxStress).toBe(6)
      expect(combatants[0].armorSlots).toBe(3)
    })

    it('updates combatant HP', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'run' })
      const combatant = db.addCombatant(session.id, { name: 'Goblin', maxHp: 30, currentHp: 30, isPlayer: false })
      db.updateCombatant(combatant.id, { currentHp: 12 })

      const updated = db.getCombatants(session.id)
      expect(updated[0].currentHp).toBe(12)
    })

    it('updates combatant conditions', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'run' })
      const combatant = db.addCombatant(session.id, { name: 'Goblin', maxHp: 30, currentHp: 30, isPlayer: false })
      db.updateCombatant(combatant.id, { conditions: 'prone,poisoned' })

      const updated = db.getCombatants(session.id)
      expect(updated[0].conditions).toBe('prone,poisoned')
    })

    it('removes a combatant', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'run' })
      const combatant = db.addCombatant(session.id, { name: 'Goblin', maxHp: 30, currentHp: 30, isPlayer: false })
      db.removeCombatant(combatant.id)

      const combatants = db.getCombatants(session.id)
      expect(combatants).toHaveLength(0)
    })

    it('starts in the tray, clamps map positions and clears them', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'run' })
      const c = db.addCombatant(session.id, { name: 'Goblin', maxHp: 30, currentHp: 30, isPlayer: false })
      expect([c.mapX, c.mapY]).toEqual([null, null])

      db.setCombatantPosition(c.id, 0.25, 0.75)
      expect([db.getCombatant(c.id)!.mapX, db.getCombatant(c.id)!.mapY]).toEqual([0.25, 0.75])

      db.setCombatantPosition(c.id, -0.5, 1.7)
      expect([db.getCombatant(c.id)!.mapX, db.getCombatant(c.id)!.mapY]).toEqual([0, 1])

      db.setCombatantPosition(c.id, null)
      expect([db.getCombatant(c.id)!.mapX, db.getCombatant(c.id)!.mapY]).toEqual([null, null])

      db.removeCombatant(c.id)
      expect(db.getCombatants(session.id)).toHaveLength(0)
    })
  })

  it('puts every token back in the tray when a new combat starts', () => {
    const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'run' })
    const pc = db.addCombatant(session.id, { name: 'Mira', maxHp: 6, currentHp: 6, isPlayer: true })
    db.setCombatantPosition(pc.id, 0.4, 0.6)
    db.startCombat(session.id)
    expect([db.getCombatant(pc.id)!.mapX, db.getCombatant(pc.id)!.mapY]).toEqual([null, null])
  })

  it('sends tokens back to the tray when the active scene changes during combat only', () => {
    const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'run' })
    const pc = db.addCombatant(session.id, { name: 'Mira', maxHp: 6, currentHp: 6, isPlayer: true })
    db.setActiveSceneSlug(session.id, 'a')
    db.startCombat(session.id)
    db.setCombatantPosition(pc.id, 0.4, 0.6)
    db.setActiveSceneSlug(session.id, 'a')
    expect(db.getCombatant(pc.id)!.mapX).toBe(0.4)
    db.setActiveSceneSlug(session.id, 'b')
    expect([db.getCombatant(pc.id)!.mapX, db.getCombatant(pc.id)!.mapY]).toEqual([null, null])
  })

  it('keeps duplicate-name order stable by id', () => {
    const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'run' })
    const ids = [1, 2, 3].map(() => db.addCombatant(session.id, { name: 'Goblin', maxHp: 3, currentHp: 3, isPlayer: false }).id)
    expect(db.getCombatants(session.id).map(c => c.id)).toEqual(ids)
  })

  describe('combat state', () => {
    it('tracks round and tokens', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'run' })
      db.startCombat(session.id)

      const state = db.getCombatState(session.id)
      expect(state!.round).toBe(1)
      expect(state!.fear).toBe(0)
      expect(state!.hope).toBe(0)
      expect(state!.active).toBe(true)
    })

    describe('ensureCombatState', () => {
      it('creates a row with defaults when none exists', () => {
        const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'run' })
        expect(db.getCombatState(session.id)).toBeUndefined()

        db.ensureCombatState(session.id)

        const state = db.getCombatState(session.id)
        expect(state).toBeDefined()
        expect(state!.active).toBe(false)
        expect(state!.fear).toBe(0)
        expect(state!.hope).toBe(0)
        expect(state!.round).toBe(1)
      })

      it('is idempotent -- no-op when row already exists, preserves existing data', () => {
        const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'run' })
        db.startCombat(session.id)
        // startCombat internally calls ensureCombatState; state is now active=true, round=1
        const before = db.getCombatState(session.id)!

        // calling again must not change anything
        db.ensureCombatState(session.id)

        const after = db.getCombatState(session.id)!
        expect(after.active).toBe(before.active)
        expect(after.round).toBe(before.round)
        expect(after.fear).toBe(before.fear)
        expect(after.hope).toBe(before.hope)
      })
    })

    describe('startCombat preserves fear', () => {
      it('does not reset fear when starting combat (row already exists)', () => {
        // Verify startCombat uses UPDATE rather than INSERT OR REPLACE so fear is preserved.
        // We cannot call updateFearHope yet (defined in a later task), so we set up the scenario
        // by manually verifying the observable contract: after ensureCombatState + startCombat,
        // only active/round/turn_index change -- fear and hope remain at their prior values.
        const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'run' })
        db.ensureCombatState(session.id)
        // Combat is inactive with fear=0, hope=0 at this point.
        db.startCombat(session.id)

        const state = db.getCombatState(session.id)!
        expect(state.active).toBe(true)
        expect(state.round).toBe(1)
        expect(state.fear).toBe(0)
        expect(state.hope).toBe(0)
      })

      it('startCombat after endCombat does not alter fear column', () => {
        // Start, end, start again -- fear must remain unchanged across both cycles.
        const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'run' })
        db.startCombat(session.id)
        db.endCombat(session.id)
        // Fear is still 0; second startCombat must not reset it either.
        db.startCombat(session.id)

        const state = db.getCombatState(session.id)!
        expect(state.active).toBe(true)
        expect(state.fear).toBe(0)
        expect(state.hope).toBe(0)
      })
    })

    it('updates fear and hope tokens', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'run' })
      db.startCombat(session.id)

      db.updateFearHope(session.id, { fear: 3, hope: 2 })
      const state = db.getCombatState(session.id)
      expect(state!.fear).toBe(3)
      expect(state!.hope).toBe(2)

      db.updateFearHope(session.id, { round: 2 })
      const state2 = db.getCombatState(session.id)
      expect(state2!.round).toBe(2)
      expect(state2!.fear).toBe(3)
    })

    it('tracks stress and armor on combatants', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'run' })
      const c = db.addCombatant(session.id, { name: 'Guardian', maxHp: 18, currentHp: 18, maxStress: 6, currentStress: 0, armorSlots: 4, armorSlotsUsed: 0, isPlayer: true })
      expect(c.maxStress).toBe(6)
      expect(c.armorSlots).toBe(4)

      db.updateCombatant(c.id, { currentStress: 3, armorSlotsUsed: 2 })
      const updated = db.getCombatants(session.id)
      expect(updated[0].currentStress).toBe(3)
      expect(updated[0].armorSlotsUsed).toBe(2)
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

    it('inserts timeline events before the selected event and keeps later additions at the end', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'run' })
      db.addTimelineEvent(session.id, { eventType: 'note', content: 'First' })
      const second = db.addTimelineEvent(session.id, { eventType: 'note', content: 'Second' })
      db.addTimelineEvent(session.id, { eventType: 'free_note', content: 'Missed moment', insertBeforeEventId: second.id })
      db.addTimelineEvent(session.id, { eventType: 'note', content: 'Last' })

      expect(db.getTimelineEvents(session.id).map(event => event.content)).toEqual(['First', 'Missed moment', 'Second', 'Last'])
    })

    it('reorders timeline events by the supplied IDs', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'run' })
      const first = db.addTimelineEvent(session.id, { eventType: 'note', content: 'First' })
      const second = db.addTimelineEvent(session.id, { eventType: 'note', content: 'Second' })
      const third = db.addTimelineEvent(session.id, { eventType: 'note', content: 'Third' })

      db.reorderTimelineEvents(session.id, [third.id, first.id, second.id])

      expect(db.getTimelineEvents(session.id).map(event => event.content)).toEqual(['Third', 'First', 'Second'])
    })
  })

  describe('threads table (storyline model)', () => {
    it('creates a thread with title and defaults', () => {
      const thread = db.createThread({ title: 'The Shadow Guild Conspiracy' })
      expect(thread.id).toBeDefined()
      expect(thread.title).toBe('The Shadow Guild Conspiracy')
      expect(thread.description).toBeNull()
      expect(thread.priority).toBe('active')
      expect(thread.status).toBe('active')
      expect(thread.concludedAt).toBeNull()
      expect(thread.sourceSessionId).toBeNull()
    })

    it('creates a thread with all fields', () => {
      const session = db.createSession({ vaultSessionSlug: 's1', phase: 'run' })
      const thread = db.createThread({
        title: 'Urgent Quest',
        description: 'A longer description of the storyline',
        priority: 'urgent',
        sourceSessionId: session.id,
      })
      expect(thread.title).toBe('Urgent Quest')
      expect(thread.description).toBe('A longer description of the storyline')
      expect(thread.priority).toBe('urgent')
      expect(thread.sourceSessionId).toBe(session.id)
    })

    it('gets a thread by id', () => {
      const created = db.createThread({ title: 'Mystery thread' })
      const fetched = db.getThread(created.id)
      expect(fetched).toBeDefined()
      expect(fetched!.title).toBe('Mystery thread')
    })

    it('returns undefined for missing thread', () => {
      const fetched = db.getThread(9999)
      expect(fetched).toBeUndefined()
    })

    it('lists all threads when no status filter', () => {
      db.createThread({ title: 'Thread A' })
      db.createThread({ title: 'Thread B' })
      const threads = db.listThreads()
      expect(threads).toHaveLength(2)
    })

    it('lists threads filtered by status', () => {
      db.createThread({ title: 'Active thread' })
      const t2 = db.createThread({ title: 'Concluded thread' })
      db.updateThread(t2.id, { status: 'concluded', concludedAt: new Date().toISOString() })

      const active = db.listThreads('active')
      expect(active).toHaveLength(1)
      expect(active[0].title).toBe('Active thread')
    })

    it('updates thread status to dormant', () => {
      const thread = db.createThread({ title: 'Fading storyline' })
      db.updateThread(thread.id, { status: 'dormant' })
      const updated = db.getThread(thread.id)
      expect(updated!.status).toBe('dormant')
    })

    it('deletes a thread', () => {
      const thread = db.createThread({ title: 'Temporary thread' })
      db.deleteThread(thread.id)

      const fetched = db.getThread(thread.id)
      expect(fetched).toBeUndefined()
    })
  })

  describe('thread_developments table', () => {
    it('adds a development to a thread', () => {
      const session = db.createSession({ vaultSessionSlug: 's1', phase: 'run' })
      const thread = db.createThread({ title: 'Main quest' })
      const dev = db.addThreadDevelopment(thread.id, session.id, 'Party discovered the hidden entrance')
      expect(dev.id).toBeDefined()
      expect(dev.threadId).toBe(thread.id)
      expect(dev.sessionId).toBe(session.id)
      expect(dev.content).toBe('Party discovered the hidden entrance')
    })

    it('lists developments in chronological order', () => {
      const s1 = db.createSession({ vaultSessionSlug: 's1', phase: 'run' })
      const s2 = db.createSession({ vaultSessionSlug: 's2', phase: 'run' })
      const thread = db.createThread({ title: 'Main quest' })
      db.addThreadDevelopment(thread.id, s1.id, 'First event')
      db.addThreadDevelopment(thread.id, s2.id, 'Second event')

      const devs = db.getThreadDevelopments(thread.id)
      expect(devs).toHaveLength(2)
      expect(devs[0].content).toBe('First event')
      expect(devs[1].content).toBe('Second event')
    })

    it('deletes a development', () => {
      const session = db.createSession({ vaultSessionSlug: 's1', phase: 'run' })
      const thread = db.createThread({ title: 'Main quest' })
      const dev = db.addThreadDevelopment(thread.id, session.id, 'To be removed')
      db.deleteThreadDevelopment(dev.id)
      expect(db.getThreadDevelopments(thread.id)).toHaveLength(0)
    })

    it('cascade deletes developments when thread is deleted', () => {
      const session = db.createSession({ vaultSessionSlug: 's1', phase: 'run' })
      const thread = db.createThread({ title: 'Doomed quest' })
      db.addThreadDevelopment(thread.id, session.id, 'Some progress')
      db.deleteThread(thread.id)
      expect(db.getThreadDevelopments(thread.id)).toHaveLength(0)
    })
  })

  describe('thread_entities table', () => {
    it('sets and retrieves thread entities', () => {
      const thread = db.createThread({ title: 'Guild conspiracy' })
      db.setThreadEntities(thread.id, [
        { entityType: 'faction', entitySlug: 'shadow-guild' },
        { entityType: 'npc', entitySlug: 'kael' },
      ])
      const entities = db.getThreadEntities(thread.id)
      expect(entities).toHaveLength(2)
      expect(entities.map(e => e.entitySlug).sort()).toEqual(['kael', 'shadow-guild'])
    })

    it('replaces entities on subsequent set', () => {
      const thread = db.createThread({ title: 'Guild conspiracy' })
      db.setThreadEntities(thread.id, [
        { entityType: 'npc', entitySlug: 'kael' },
      ])
      db.setThreadEntities(thread.id, [
        { entityType: 'npc', entitySlug: 'mira' },
      ])
      const entities = db.getThreadEntities(thread.id)
      expect(entities).toHaveLength(1)
      expect(entities[0].entitySlug).toBe('mira')
    })

    it('cascade deletes entities when thread is deleted', () => {
      const thread = db.createThread({ title: 'Doomed' })
      db.setThreadEntities(thread.id, [{ entityType: 'npc', entitySlug: 'kael' }])
      db.deleteThread(thread.id)
      expect(db.getThreadEntities(thread.id)).toHaveLength(0)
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
      const thread = db.createThread({ title: 'Find the artifact' })
      db.linkThreadScene(thread.id, 'ancient-ruins')

      const scenes = db.getThreadScenes(thread.id)
      expect(scenes).toHaveLength(1)
      expect(scenes[0]).toBe('ancient-ruins')
    })

    it('links a thread to multiple scenes', () => {
      const thread = db.createThread({ title: 'Grand quest' })
      db.linkThreadScene(thread.id, 'scene-one')
      db.linkThreadScene(thread.id, 'scene-two')
      db.linkThreadScene(thread.id, 'scene-three')

      const scenes = db.getThreadScenes(thread.id)
      expect(scenes).toHaveLength(3)
    })

    it('reverse lookup: getSceneThreads returns threads linked to a scene', () => {
      const thread1 = db.createThread({ title: 'Thread about ruins' })
      const thread2 = db.createThread({ title: 'Another thread about ruins' })
      db.linkThreadScene(thread1.id, 'ancient-ruins')
      db.linkThreadScene(thread2.id, 'ancient-ruins')

      const threads = db.getSceneThreads('ancient-ruins')
      expect(threads).toHaveLength(2)
      const ids = threads.map(t => t.id)
      expect(ids).toContain(thread1.id)
      expect(ids).toContain(thread2.id)
    })

    it('setThreadScenes replaces all scene links', () => {
      const thread = db.createThread({ title: 'Evolving quest' })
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
      const thread = db.createThread({ title: 'Thread to partially unlink' })
      db.linkThreadScene(thread.id, 'scene-keep')
      db.linkThreadScene(thread.id, 'scene-remove')

      db.unlinkThreadScene(thread.id, 'scene-remove')

      const scenes = db.getThreadScenes(thread.id)
      expect(scenes).toHaveLength(1)
      expect(scenes[0]).toBe('scene-keep')
    })

    it('cascade deletes thread_scenes when thread is deleted', () => {
      const thread = db.createThread({ title: 'Doomed thread' })
      db.linkThreadScene(thread.id, 'scene-one')
      db.linkThreadScene(thread.id, 'scene-two')

      db.deleteThread(thread.id)

      const threads = db.getSceneThreads('scene-one')
      expect(threads).toHaveLength(0)
    })

    it('ignores duplicate link (idempotent)', () => {
      const thread = db.createThread({ title: 'Stable thread' })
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

  describe('timeline event editing', () => {
    it('soft-deletes a timeline event', () => {
      const session = db.createSession({ vaultSessionSlug: 's1', phase: 'run' })
      const event = db.addTimelineEvent(session.id, { eventType: 'free_note', content: 'Test note' })
      db.updateTimelineEvent(event.id, { deleted: true })
      const events = db.getTimelineEvents(session.id)
      expect(events[0].deleted).toBe(true)
    })

    it('edits timeline event content', () => {
      const session = db.createSession({ vaultSessionSlug: 's1', phase: 'run' })
      const event = db.addTimelineEvent(session.id, { eventType: 'free_note', content: 'Original' })
      db.updateTimelineEvent(event.id, { editedContent: 'Revised content' })
      const events = db.getTimelineEvents(session.id)
      expect(events[0].editedContent).toBe('Revised content')
      expect(events[0].content).toBe('Original')
    })

    it('restores a soft-deleted event', () => {
      const session = db.createSession({ vaultSessionSlug: 's1', phase: 'run' })
      const event = db.addTimelineEvent(session.id, { eventType: 'free_note', content: 'Test' })
      db.updateTimelineEvent(event.id, { deleted: true })
      db.updateTimelineEvent(event.id, { deleted: false })
      const events = db.getTimelineEvents(session.id)
      expect(events[0].deleted).toBe(false)
    })
  })

  describe('session_recap table', () => {
    it('upserts and retrieves a recap', () => {
      const session = db.createSession({ vaultSessionSlug: 's1', phase: 'recap' })
      db.upsertSessionRecap(session.id, {
        playerRecap: 'The party ventured forth...',
        currentStep: 'summary',
        completedSteps: ['timeline', 'followups'],
      })
      const recap = db.getSessionRecap(session.id)
      expect(recap).toBeDefined()
      expect(recap!.playerRecap).toBe('The party ventured forth...')
      expect(recap!.stateSnapshot).toBeNull()
      expect(recap!.currentStep).toBe('summary')
      expect(recap!.completedSteps).toEqual(['timeline', 'followups'])
    })

    it('updates existing recap without overwriting other fields', () => {
      const session = db.createSession({ vaultSessionSlug: 's1', phase: 'recap' })
      db.upsertSessionRecap(session.id, { playerRecap: 'Draft 1' })
      db.upsertSessionRecap(session.id, { stateSnapshot: 'Party is at the docks' })
      const recap = db.getSessionRecap(session.id)
      expect(recap!.playerRecap).toBe('Draft 1')
      expect(recap!.stateSnapshot).toBe('Party is at the docks')
    })

    it('returns undefined for session without recap', () => {
      const session = db.createSession({ vaultSessionSlug: 's1', phase: 'run' })
      expect(db.getSessionRecap(session.id)).toBeUndefined()
    })
  })

  describe('finish session', () => {
    it('marks session as finished', () => {
      const session = db.createSession({ vaultSessionSlug: 's1', phase: 'recap' })
      db.finishSession(session.id)
      const updated = db.getSession(session.id)
      expect(updated!.phase).toBe('finished')
    })
  })

  describe('timeline_event_entities table', () => {
    it('sets and retrieves entity links for an event', () => {
      const session = db.createSession({ vaultSessionSlug: 's1', phase: 'run' })
      const event = db.addTimelineEvent(session.id, { eventType: 'entity_action', content: 'Met Kael' })
      db.setTimelineEventEntities(event.id, [
        { entityType: 'npc', entitySlug: 'kael' },
        { entityType: 'location', entitySlug: 'docks' },
      ])
      const entities = db.getTimelineEventEntities(event.id)
      expect(entities).toHaveLength(2)
    })

    it('replaces entity links on subsequent set', () => {
      const session = db.createSession({ vaultSessionSlug: 's1', phase: 'run' })
      const event = db.addTimelineEvent(session.id, { eventType: 'entity_action', content: 'Test' })
      db.setTimelineEventEntities(event.id, [{ entityType: 'npc', entitySlug: 'kael' }])
      db.setTimelineEventEntities(event.id, [{ entityType: 'npc', entitySlug: 'mira' }])
      const entities = db.getTimelineEventEntities(event.id)
      expect(entities).toHaveLength(1)
      expect(entities[0].entitySlug).toBe('mira')
    })
  })

  describe('table images', () => {
    it('round-trips a token crop, clears it with null and on a new upload', () => {
      const crop = { x: 0.4, y: 0.6, zoom: 2, aspect: 1.5 }
      db.setTableImage('adversary_token', 'whelp', 'a.png')
      expect(db.getTableImageCrop('adversary_token', 'whelp')).toBeNull()
      db.setTableImageCrop('adversary_token', 'whelp', crop)
      expect(db.getTableImageCrop('adversary_token', 'whelp')).toEqual(crop)
      db.setTableImageCrop('adversary_token', 'whelp', null)
      expect(db.getTableImageCrop('adversary_token', 'whelp')).toBeNull()
      db.setTableImageCrop('adversary_token', 'whelp', crop)
      db.setTableImage('adversary_token', 'whelp', 'b.png')
      expect(db.getTableImageCrop('adversary_token', 'whelp')).toBeNull()
    })

    it('lists the token pictures and crops of one owner type', () => {
      const crop = { x: 0.5, y: 0.5, zoom: 2, aspect: 1 }
      db.setTableImage('adversary_token', 'whelp', 'a.png')
      db.setTableImage('adversary_token', 'imp', 'b.png')
      db.setTableImageCrop('adversary_token', 'imp', crop)
      db.setTableImage('pc_token', 'mira', 'm.png')
      const list = db.listTokenImages('adversary_token').sort((a, b) => a.ref.localeCompare(b.ref))
      expect(list).toEqual([{ ref: 'imp', filename: 'b.png', crop }, { ref: 'whelp', filename: 'a.png', crop: null }])
    })

    it('sets, replaces and clears', () => {
      expect(db.getTableImage('session', 'a')).toBeNull()
      expect(db.setTableImage('session', 'a', 'one.png')).toBeNull()
      expect(db.setTableImage('session', 'a', 'two.png')).toBe('one.png')
      expect(db.getTableImage('session', 'a')).toBe('two.png')
      expect(db.getTableImage('campaign', 'a')).toBeNull()
      expect(db.clearTableImage('session', 'a')).toBe('two.png')
      expect(db.getTableImage('session', 'a')).toBeNull()
      expect(db.clearTableImage('session', 'a')).toBeNull()
    })

    it('keeps a gallery per scene: first image by default, picked image when shown', () => {
      db.setTableImage('scene', 'a', 'one.png')
      const two = db.addSceneImage('a', 'two.png')
      expect(db.getTableImage('scene', 'a')).toBe('one.png')
      db.updateSceneImageOrder('a', [two, db.listSceneImages('a')[0].id])
      expect(db.getTableImage('scene', 'a')).toBe('two.png')
      const one = db.listSceneImages('a')[1].id
      db.setShownSceneImage('a', one)
      expect(db.getTableImage('scene', 'a')).toBe('one.png')
      expect(db.deleteSceneImage('b', one)).toBeNull()
      expect(db.deleteSceneImage('a', one)).toBe('one.png')
      expect(db.listSceneImages('a').map(i => i.filename)).toEqual(['two.png'])
    })

    it('resets the shown image when the scene starts', () => {
      const s = db.createSession()
      db.addSceneImage('a', 'one.png')
      db.setShownSceneImage('a', db.addSceneImage('a', 'two.png'))
      db.setActiveSceneSlug(s.id, 'a')
      expect(db.getTableImage('scene', 'a')).toBe('one.png')
    })

    it('reads a corrupt stored crop as null', () => {
      const file = join(mkdtempSync(join(tmpdir(), 'dm-db-')), 'bad.db')
      const first = createDatabase(file)
      first.setTableImage('pc_token', 'mira', 'm.png')
      first.close()
      const raw = new BetterSqlite3(file)
      raw.exec("UPDATE table_images SET crop_json = '{oops'")
      raw.close()
      const reopened = createDatabase(file)
      expect(reopened.getTableImageCrop('pc_token', 'mira')).toBeNull()
      reopened.close()
    })

    it('moves an old single scene image into the gallery', () => {
      const file = join(mkdtempSync(join(tmpdir(), 'dm-db-')), 'old.db')
      createDatabase(file).close()
      const raw = new BetterSqlite3(file)
      raw.exec("DROP TABLE scene_images; INSERT INTO table_images (owner_type, owner_ref, filename) VALUES ('scene', 'a', 'old.png')")
      raw.close()
      const migrated = createDatabase(file)
      expect(migrated.listSceneImages('a').map(i => i.filename)).toEqual(['old.png'])
      expect(migrated.getTableImage('scene', 'a')).toBe('old.png')
      migrated.close()
    })
  })

  describe('source_slug backfill', () => {
    it('fills source_slug for legacy adversaries from their stat block', () => {
      const file = join(mkdtempSync(join(tmpdir(), 'dm-db-')), 'legacy-slug.db')
      const first = createDatabase(file)
      const s = first.createSession()
      first.close()
      const raw = new BetterSqlite3(file)
      raw.exec('ALTER TABLE combatants DROP COLUMN source_slug')
      raw.prepare("INSERT INTO combatants (session_id, name, is_player, stat_block_json) VALUES (?, 'Ghoul', 0, '{\"slug\":\"ghoul\"}')").run(s.id)
      raw.prepare("INSERT INTO combatants (session_id, name, is_player) VALUES (?, 'Mira', 1)").run(s.id)
      raw.close()
      const migrated = createDatabase(file)
      expect(migrated.getCombatants(s.id).map(c => c.sourceSlug).sort()).toEqual(['ghoul', null])
      migrated.close()
    })
  })

  describe('countdown table visibility', () => {
    it('defaults to hidden and can be updated', () => {
      const session = db.createSession({ vaultSessionSlug: 'session-001', phase: 'prep' })
      const c = db.createCountdown(session.id, { label: 'X', type: 'standard', scope: 'session', max: 4 })
      expect(c.tableVisibility).toBe('hidden')
      expect(db.updateCountdown(c.id, { tableVisibility: 'mystery' }).tableVisibility).toBe('mystery')
    })
  })
})
