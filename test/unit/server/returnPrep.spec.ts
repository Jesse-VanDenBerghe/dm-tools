import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import BetterSqlite3 from 'better-sqlite3'
import { createError } from 'h3'
import { createDatabase, type Combatant, type Database } from '~/server/utils/db'
import { VaultService } from '~/server/utils/vault'
import { applyCombatAttack, createCombatAttack, getCombatAttack } from '~/server/utils/combatAttacks'
import { applyEncounterAction, createEncounterAction, getEncounterAction } from '~/server/utils/encounterActions'

const ROOT = join(__dirname, '__return-prep-test__')
const PATH = join(ROOT, 'campaign.db')
const configuredAttack = { id: 'strike', name: 'Strike', type: 'attack', fearCost: 1, description: '', trigger: '', modifier: 2, damage: '1', damageType: 'physical' }
const stats = { attackName: 'Basic', attackModifier: 2, attackDamage: '1', attackDamageType: 'physical', attackRange: 'melee', actions: [configuredAttack] }
const tables = ['sessions', 'timeline_events', 'timeline_event_entities', 'follow_ups', 'combatants', 'combat_state', 'combat_attacks', 'encounter_actions', 'session_beat_usage', 'death_moves', 'spotlight_history', 'session_recap', 'session_scenes', 'session_flow_blocks', 'session_references', 'scene_beats', 'scene_beat_outcomes', 'countdowns', 'threads', 'thread_developments', 'session_watch_items', 'daggerheart_campaign_state']

describe('returning a running session to prep', () => {
  let db: Database
  let sql: BetterSqlite3.Database
  let vault: VaultService
  let sessionId: number
  let pc: Combatant
  let enemy: Combatant
  let eventId: number
  let basicId: number
  let actionId: number
  let envId: number
  let prepFollowUpId: number
  let linkedFollowUpId: number

  beforeEach(async () => {
    mkdirSync(ROOT, { recursive: true })
    db = createDatabase(PATH)
    sql = new BetterSqlite3(PATH)
    vault = new VaultService(join(ROOT, 'vault'))
    sessionId = db.startSession(db.createSession().id).id
    sql.prepare('UPDATE sessions SET run_started_at = ? WHERE id = ?').run('2000-01-01 12:00:00', sessionId)
    db.startCombat(sessionId)
    db.updateFearHope(sessionId, { fear: 6, hope: 3, round: 4 })
    await vault.writeEntity('pc', 'hero', { name: 'Hero', max_hp: 6, current_hp: 6, current_hope: 4, current_stress: 2, armor_slots_used: 1 }, 'Biography')
    pc = db.addCombatant(sessionId, { name: 'Hero', isPlayer: true, pcSlug: 'hero', maxHp: 6, currentHp: 6, evasion: 12, thresholdMajor: 6, thresholdSevere: 10 })
    enemy = db.addCombatant(sessionId, { name: 'Raider', isPlayer: false, maxHp: 6, currentHp: 6, statBlock: stats })
    db.setActiveSceneSlug(sessionId, 'ambush')
    db.addSessionScene(sessionId, { sceneSlug: 'ambush' })
    db.createFlowBlock(sessionId, { blockType: 'scene', sceneSlug: 'ambush', sortOrder: 0 })
    const ref = db.createSessionReference(sessionId, { referenceType: 'environment', label: 'Storm', statBlock: { actions: [configuredAttack] } })
    envId = ref.id
    db.setCombatEnvironmentReferences(sessionId, [ref.id])
    const beat = db.createSceneBeat({ sceneSlug: 'ambush', description: 'Ambush!', anchorHeader: null, sortOrder: 0 })
    const outcome = db.createBeatOutcome({ beatId: beat.id, description: 'Victory', sortOrder: 0 })
    db.markBeatUsed(sessionId, { beatId: beat.id, outcomeId: outcome.id })
    eventId = db.addTimelineEvent(sessionId, { eventType: 'note', content: 'A reveal', sceneSlug: 'ambush' }).id
    db.setTimelineEventEntities(eventId, [{ entityType: 'npc', entitySlug: 'guide' }])
    linkedFollowUpId = db.createFollowUp(sessionId, { timelineEventId: eventId, kind: 'reveal', content: 'Review the reveal' }).id
    prepFollowUpId = db.createFollowUp(sessionId, { kind: 'note', content: 'Prepared reminder' }).id
    db.recordDeathMove(sessionId, { combatantId: pc.id, combatantName: pc.name, move: 'avoid_death', scar: 'Run-derived scar record' })
    sql.prepare('INSERT INTO spotlight_history (session_id, actor_type, actor_name) VALUES (?, ?, ?)').run(sessionId, 'pc', pc.name)
    db.upsertSessionRecap(sessionId, { playerRecap: 'Old run recap', completedSteps: ['timeline'] })
    const countdown = db.createCountdown(sessionId, { label: 'Prepared clock', type: 'standard', scope: 'session', current: 3, max: 6 })
    db.tickCountdown(countdown.id)
    db.createCountdown(sessionId, { label: 'Campaign clock', type: 'long-term', scope: 'campaign', max: 8 })
    const thread = db.createThread({ title: 'Open plot', sourceSessionId: sessionId })
    db.addThreadDevelopment(thread.id, sessionId, 'Keep prepared plot context')
    db.createWatchItem({ sourceSessionId: sessionId, kind: 'thread', threadId: thread.id, label: 'Investigate' })
    basicId = basic().id
    actionId = structured().id
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    sql.close()
    db.close()
    rmSync(ROOT, { recursive: true, force: true })
  })

  function basic() {
    return createCombatAttack(db, { sessionId, attackerId: enemy.id, targetId: pc.id, actionId: 'standard' }, () => 10)
  }

  function structured() {
    return createEncounterAction(db, { sessionId, source: { kind: 'adversary', combatantId: enemy.id }, actionId: 'strike', targetId: pc.id }, () => 10)
  }

  function snapshot() {
    return Object.fromEntries(tables.map(table => [table, sql.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all()]))
  }

  it('preserves every live/prepared record, combat generation, clock identity and allocated number', async () => {
    const before = snapshot()
    const sheet = await vault.readEntity('pc', 'hero')
    const session = db.markSessionPrep(sessionId, 'preserve')
    expect(session).toMatchObject({ phase: 'prep', sessionNumber: 1, runStartedAt: '2000-01-01 12:00:00', activeSceneSlug: 'ambush' })
    expect(snapshot()).toEqual({ ...before, sessions: (before.sessions as Array<Record<string, unknown>>).map(row => row.id === sessionId ? { ...row, phase: 'prep' } : row) })
    expect(db.getCombatState(sessionId)?.active).toBe(true)
    expect(await vault.readEntity('pc', 'hero')).toEqual(sheet)
    expect(db.startSession(sessionId)).toMatchObject({ phase: 'run', sessionNumber: 1, runStartedAt: '2000-01-01 12:00:00' })
    expect(snapshot()).toEqual(before)
  })

  it('resumes preserved state after database reopen without resequencing or a new timestamp', () => {
    db.markSessionPrep(sessionId, 'preserve')
    db.close()
    db = createDatabase(PATH)
    expect(db.startSession(sessionId)).toMatchObject({ sessionNumber: 1, runStartedAt: '2000-01-01 12:00:00', activeSceneSlug: 'ambush' })
    expect(db.getCombatState(sessionId)).toMatchObject({ active: true, round: 4, environmentReferenceIds: [envId] })
    expect(getCombatAttack(db, basicId, sessionId).status).toBe('pending')
    expect(getEncounterAction(db, actionId, sessionId).status).toBe('pending')
  })

  it('atomically clears run data, preserving Fear, character sheets and prep configuration', async () => {
    const before = snapshot()
    const sheet = await vault.readEntity('pc', 'hero')
    const generation = db.getCombatGeneration(sessionId)
    const write = vi.spyOn(vault, 'writeEntity')
    const session = db.markSessionPrep(sessionId, 'reset')
    expect(session).toMatchObject({ phase: 'prep', activeSceneSlug: null, sessionNumber: 1, runStartedAt: null })
    for (const table of ['timeline_events', 'timeline_event_entities', 'combatants', 'combat_attacks', 'encounter_actions', 'session_beat_usage', 'death_moves', 'spotlight_history', 'session_recap']) {
      expect(sql.prepare(`SELECT * FROM ${table}`).all()).toEqual([])
    }
    expect(db.getFollowUp(linkedFollowUpId)).toBeUndefined()
    expect(db.getFollowUp(prepFollowUpId)?.content).toBe('Prepared reminder')
    expect(db.getCombatState(sessionId)).toMatchObject({ active: false, round: 1, turnIndex: 0, hope: 0, fear: 6 })
    expect(db.getCombatState(sessionId)?.environmentReferenceIds).toBeUndefined()
    expect(db.getCombatGeneration(sessionId)).toBe(generation + 1)
    const after = snapshot()
    for (const table of ['session_scenes', 'session_flow_blocks', 'session_references', 'scene_beats', 'scene_beat_outcomes', 'countdowns', 'threads', 'thread_developments', 'session_watch_items', 'daggerheart_campaign_state']) {
      expect(after[table]).toEqual(before[table])
    }
    expect(await vault.readEntity('pc', 'hero')).toEqual(sheet)
    expect(write).not.toHaveBeenCalled()
    expect(sql.pragma('foreign_key_check')).toEqual([])
    expect(() => getCombatAttack(db, basicId, sessionId)).toThrow('not found')
    expect(() => getEncounterAction(db, actionId, sessionId)).toThrow('not found')
  })

  it('reset gives the next start a fresh clock while retaining its number and reserving the next fresh number', () => {
    const original = db.getSession(sessionId)!
    db.markSessionPrep(sessionId, 'reset')
    const restarted = db.startSession(sessionId)
    expect(restarted.sessionNumber).toBe(original.sessionNumber)
    expect(restarted.runStartedAt).toBeTruthy()
    expect(restarted.runStartedAt).not.toBe(original.runStartedAt)
    db.updateSessionPhase(sessionId, 'finished')
    expect(db.startSession(db.createSession().id).sessionNumber).toBe(2)
  })

  it('does not change any other session records or independent campaign database', () => {
    const other = db.createSession({ phase: 'ready' })
    const otherPc = db.addCombatant(other.id, { name: 'Other', isPlayer: true, maxHp: 5, currentHp: 3 })
    db.startCombat(other.id)
    db.setActiveSceneSlug(other.id, 'other-scene')
    const event = db.addTimelineEvent(other.id, { eventType: 'note', content: 'Keep' })
    db.setTimelineEventEntities(event.id, [{ entityType: 'npc', entitySlug: 'other' }])
    const follow = db.createFollowUp(other.id, { timelineEventId: event.id, kind: 'note', content: 'Keep follow-up' })
    const otherState = db.getCombatState(other.id)
    const secondCampaign = createDatabase(':memory:')
    try {
      const second = secondCampaign.createSession({ phase: 'run' })
      secondCampaign.startCombat(second.id)
      secondCampaign.updateFearHope(second.id, { fear: 9 })
      secondCampaign.addTimelineEvent(second.id, { eventType: 'note', content: 'Other campaign' })
      db.markSessionPrep(sessionId, 'reset')
      expect(db.getSession(other.id)).toMatchObject({ ...other, activeSceneSlug: 'other-scene' })
      expect(db.getCombatant(otherPc.id)).toEqual(otherPc)
      expect(db.getCombatState(other.id)).toEqual(otherState)
      expect(db.getTimelineEvents(other.id)).toHaveLength(1)
      expect(db.getTimelineEventEntities(event.id)).toHaveLength(1)
      expect(db.getFollowUp(follow.id)).toEqual(follow)
      expect(secondCampaign.getSession(second.id)?.phase).toBe('run')
      expect(secondCampaign.getCampaignFear()).toBe(9)
      expect(secondCampaign.getTimelineEvents(second.id)).toHaveLength(1)
    } finally { secondCampaign.close() }
  })

  it('rolls back every deletion/reset if the final phase update fails', () => {
    const before = snapshot()
    sql.exec(`CREATE TRIGGER reject_return_prep BEFORE UPDATE OF phase ON sessions WHEN NEW.phase = 'prep' BEGIN SELECT RAISE(ABORT, 'forced reset failure'); END;`)
    expect(() => db.markSessionPrep(sessionId, 'reset')).toThrow('forced reset failure')
    expect(snapshot()).toEqual(before)
    expect(sql.pragma('foreign_key_check')).toEqual([])
  })

  it.each(['basic', 'structured'] as const)('blocks reset with unresolved %s PC synchronization, then permits it after a retry', async kind => {
    const id = kind === 'basic' ? basicId : actionId
    const apply = kind === 'basic' ? applyCombatAttack : applyEncounterAction
    vi.spyOn(vault, 'writeEntity').mockRejectedValueOnce(new Error('vault unavailable'))
    await expect(apply(db, vault, id, sessionId, false)).rejects.toMatchObject({ statusCode: 503 })
    const before = snapshot()
    expect(() => db.markSessionPrep(sessionId, 'reset')).toThrow('pending PC vault synchronization')
    expect(snapshot()).toEqual(before)
    await apply(db, vault, id, sessionId, false)
    const sheet = await vault.readEntity('pc', 'hero')
    db.markSessionPrep(sessionId, 'reset')
    expect(db.getSession(sessionId)?.phase).toBe('prep')
    expect(db.getCampaignFear()).toBe(5)
    expect(await vault.readEntity('pc', 'hero')).toEqual(sheet)
  })

  it.each(['basic', 'structured'] as const)('allows already applied %s sync retry while preserved in prep without repeating mutations', async kind => {
    const id = kind === 'basic' ? basicId : actionId
    const apply = kind === 'basic' ? applyCombatAttack : applyEncounterAction
    vi.spyOn(vault, 'writeEntity').mockRejectedValueOnce(new Error('vault unavailable'))
    await expect(apply(db, vault, id, sessionId, false)).rejects.toMatchObject({ statusCode: 503 })
    db.markSessionPrep(sessionId, 'preserve')
    const hp = db.getCombatant(pc.id)?.currentHp
    const events = db.getTimelineEvents(sessionId)
    expect((await apply(db, vault, id, sessionId, false)).pcSyncPending).toBeUndefined()
    expect(db.getSession(sessionId)?.phase).toBe('prep')
    expect(db.getCombatant(pc.id)?.currentHp).toBe(hp)
    expect(db.getCampaignFear()).toBe(5)
    expect(db.getTimelineEvents(sessionId)).toEqual(events)
  })

  it.each(['basic', 'structured'] as const)('prohibits %s creation/pending application in preserved prep, then allows the saved draft on resume', async kind => {
    const id = kind === 'basic' ? basicId : actionId
    const apply = kind === 'basic' ? applyCombatAttack : applyEncounterAction
    const create = kind === 'basic' ? basic : structured
    db.markSessionPrep(sessionId, 'preserve')
    const before = snapshot()
    expect(() => create()).toThrow(kind === 'basic' ? 'not running' : 'not active')
    await expect(apply(db, vault, id, sessionId, false)).rejects.toMatchObject({ statusCode: 409 })
    expect(snapshot()).toEqual(before)
    db.startSession(sessionId)
    expect((await apply(db, vault, id, sessionId, false)).status).toBe('applied')
    expect(db.getCampaignFear()).toBe(5)
  })

  it('prohibits environment action creation and application in preserved prep', async () => {
    const input = { sessionId, source: { kind: 'environment', referenceId: envId } as const, actionId: 'strike', targetId: pc.id }
    const draft = createEncounterAction(db, input, () => 10)
    db.markSessionPrep(sessionId, 'preserve')
    expect(() => createEncounterAction(db, input)).toThrow('not active')
    await expect(applyEncounterAction(db, vault, draft.id, sessionId, false)).rejects.toMatchObject({ statusCode: 409 })
    expect(db.getCampaignFear()).toBe(6)
    db.startSession(sessionId)
    await applyEncounterAction(db, vault, draft.id, sessionId, false)
    expect(db.getCampaignFear()).toBe(5)
  })

  it('enforces one running session on resume without changing preserved identity', () => {
    db.markSessionPrep(sessionId, 'preserve')
    const paused = db.getSession(sessionId)
    const other = db.startSession(db.createSession().id)
    expect(other.sessionNumber).toBe(2)
    expect(() => db.startSession(sessionId)).toThrow('already running')
    expect(db.getSession(sessionId)).toEqual(paused)
    db.updateSessionPhase(other.id, 'finished')
    expect(db.startSession(sessionId).sessionNumber).toBe(1)
  })

  it('prioritizes the currently running PC over a preserved paused combat when syncing character edits', () => {
    db.markSessionPrep(sessionId, 'preserve')
    expect(db.getActivePcCombatant('hero')?.id).toBe(pc.id)
    const other = db.startSession(db.createSession().id)
    db.startCombat(other.id)
    const current = db.addCombatant(other.id, { name: 'Hero', pcSlug: 'hero', isPlayer: true, maxHp: 6, currentHp: 5 })
    expect(db.getActivePcCombatant('hero')?.id).toBe(current.id)
    db.syncPcCombatant('hero', { evasion: 20 })
    expect(db.getCombatant(current.id)?.evasion).toBe(20)
    expect(db.getCombatant(pc.id)).toEqual(pc)
  })

  it('supports ready demotion with no mode and does not clear any existing data', () => {
    db.updateSessionPhase(sessionId, 'ready')
    const before = snapshot()
    expect(db.markSessionPrep(sessionId).phase).toBe('prep')
    expect(snapshot()).toEqual({ ...before, sessions: (before.sessions as Array<Record<string, unknown>>).map(row => ({ ...row, phase: 'prep' })) })
  })

  it.each([undefined, null, '', 'RESET', true, {}, 0])('requires explicit valid running mode (%s)', mode => {
    const before = snapshot()
    expect(() => db.markSessionPrep(sessionId, mode as never)).toThrow()
    expect(snapshot()).toEqual(before)
  })

  it.each(['prep', 'recap', 'finished'] as const)('rejects unsupported %s transitions without any mutation', phase => {
    db.updateSessionPhase(sessionId, phase)
    const before = snapshot()
    expect(() => db.markSessionPrep(sessionId, 'preserve')).toThrow('Only ready or running')
    expect(snapshot()).toEqual(before)
  })

  it('rejects nonexistent sessions and strict invalid ids', () => {
    expect(() => db.markSessionPrep(999, 'reset')).toThrow('Session not found')
    for (const id of [0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
      expect(() => db.markSessionPrep(id, 'preserve')).toThrow('Invalid sessionId')
    }
    expect(() => db.startSession(999)).toThrow('Session not found')
  })

  it('rejects ready reset rather than allowing a destructive backward-compatible demotion', () => {
    db.updateSessionPhase(sessionId, 'ready')
    const before = snapshot()
    expect(() => db.markSessionPrep(sessionId, 'reset')).toThrow('only available for running')
    expect(snapshot()).toEqual(before)
  })

  async function routes() {
    vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
    vi.stubGlobal('createError', createError)
    let body: unknown = {}
    let id = String(sessionId)
    vi.stubGlobal('readBody', async () => body)
    vi.stubGlobal('getRouterParam', () => id)
    const mark = (await import('~/server/api/sessions/[id]/mark-prep.post')).default
    const start = (await import('~/server/api/sessions/[id]/start.post')).default
    const put = (await import('~/server/api/sessions/[id].put')).default
    return { mark, start, put, event: { context: { db, vault } } as never, body: (value: unknown) => { body = value }, id: (value: string) => { id = value } }
  }

  it('serves explicit preserve/reset mark-prep and stable resume through the routes', async () => {
    const api = await routes()
    api.body({})
    await expect(api.mark(api.event)).rejects.toMatchObject({ statusCode: 400 })
    api.body({ mode: 'preserve' })
    expect(await api.mark(api.event)).toMatchObject({ phase: 'prep', sessionNumber: 1 })
    expect(api.start(api.event)).toMatchObject({ phase: 'run', runStartedAt: '2000-01-01 12:00:00', sessionNumber: 1 })
    api.body({ mode: 'reset' })
    expect(await api.mark(api.event)).toMatchObject({ phase: 'prep', runStartedAt: null, sessionNumber: 1 })
    expect(api.start(api.event).sessionNumber).toBe(1)
    expect(db.getTimelineEvents(sessionId)).toEqual([])
  })

  it.each([
    ['basic', 'preserve'], ['basic', 'reset'], ['structured', 'preserve'], ['structured', 'reset'],
  ] as const)('serializes %s PC flushing before the %s transition', async (kind, mode) => {
    const api = await routes()
    api.body({ mode })
    const id = kind === 'basic' ? basicId : actionId
    const apply = kind === 'basic' ? applyCombatAttack : applyEncounterAction
    let release!: () => void
    let started!: () => void
    const blocked = new Promise<void>(resolve => { release = resolve })
    const flushing = new Promise<void>(resolve => { started = resolve })
    const write = vault.writeEntity.bind(vault)
    vi.spyOn(vault, 'writeEntity').mockImplementationOnce(async (...args) => {
      started()
      await blocked
      await write(...args)
    })
    const applying = apply(db, vault, id, sessionId, false)
    await flushing
    const transition = api.mark(api.event)
    let transitioned = false
    void transition.then(() => { transitioned = true }, () => { transitioned = true })
    await Promise.resolve()
    await Promise.resolve()
    expect(transitioned).toBe(false)
    expect(db.getSession(sessionId)?.phase).toBe('run')
    const pending = kind === 'basic' ? db.getStoredCombatAttack(id, sessionId) : db.getStoredEncounterAction(id, sessionId)
    expect(pending && ('pendingPcs' in pending ? pending.pendingPcs?.[0] : pending.pendingPc)).toMatchObject({ id: pc.id, currentHp: 5 })
    release()
    expect((await applying).pcSyncPending).toBeUndefined()
    expect((await transition).phase).toBe('prep')
    expect((await vault.readEntity('pc', 'hero')).data.current_hp).toBe(5)
    expect(db.getCampaignFear()).toBe(5)
    if (mode === 'reset') {
      expect(db.getCombatants(sessionId)).toEqual([])
      expect(db.getTimelineEvents(sessionId)).toEqual([])
    } else {
      expect(db.getCombatant(pc.id)?.currentHp).toBe(5)
      expect(db.getTimelineEvents(sessionId)).toHaveLength(2)
    }
  })

  it.each([
    ['basic', 'preserve'], ['basic', 'reset'], ['structured', 'preserve'], ['structured', 'reset'],
  ] as const)('retains failed %s outbox data when a concurrent %s transition waits for flushing', async (kind, mode) => {
    const api = await routes()
    api.body({ mode })
    const id = kind === 'basic' ? basicId : actionId
    const apply = kind === 'basic' ? applyCombatAttack : applyEncounterAction
    let release!: () => void
    let started!: () => void
    const blocked = new Promise<void>(resolve => { release = resolve })
    const flushing = new Promise<void>(resolve => { started = resolve })
    vi.spyOn(vault, 'writeEntity').mockImplementationOnce(async () => {
      started()
      await blocked
      throw new Error('vault unavailable')
    })
    const applying = apply(db, vault, id, sessionId, false)
    const failedApply = expect(applying).rejects.toMatchObject({ statusCode: 503 })
    await flushing
    const transition = api.mark(api.event)
    const returned = mode === 'reset'
      ? expect(transition).rejects.toMatchObject({ statusCode: 409, statusMessage: expect.stringContaining('retry Apply') })
      : expect(transition).resolves.toMatchObject({ phase: 'prep' })
    release()
    await failedApply
    await returned
    const pending = kind === 'basic' ? db.getStoredCombatAttack(id, sessionId) : db.getStoredEncounterAction(id, sessionId)
    expect(pending && ('pendingPcs' in pending ? pending.pendingPcs?.[0] : pending.pendingPc)).toMatchObject({ id: pc.id, currentHp: 5 })
    expect(db.getSession(sessionId)?.phase).toBe(mode === 'reset' ? 'run' : 'prep')
    expect(db.getCombatant(pc.id)?.currentHp).toBe(5)
    expect(db.getTimelineEvents(sessionId)).toHaveLength(2)
    expect(db.getCampaignFear()).toBe(5)
    await apply(db, vault, id, sessionId, false)
    expect(db.getCampaignFear()).toBe(5)
    expect(db.getTimelineEvents(sessionId)).toHaveLength(2)
    expect((await vault.readEntity('pc', 'hero')).data.current_hp).toBe(5)
  })

  it('rejects PUT bypasses but permits ordinary prep/ready title edits and legacy ready demotion', async () => {
    const api = await routes()
    for (const phase of ['prep', 'ready']) {
      api.body({ phase, title: 'Should not change' })
      await expect(api.put(api.event)).rejects.toMatchObject({ statusCode: 409 })
      expect(db.getSession(sessionId)?.title).toBeNull()
    }
    api.body({ mode: 'preserve' })
    await api.mark(api.event)
    api.body({ phase: 'ready', title: 'Adjusted prep' })
    expect(await api.put(api.event)).toMatchObject({ phase: 'ready', title: 'Adjusted prep' })
    api.body({})
    expect((await api.mark(api.event)).phase).toBe('prep')
  })

  it('validates route identifiers, modes, phases and unknown sessions before mutations', async () => {
    const api = await routes()
    const before = snapshot()
    for (const id of ['bad', '0', '-1', '1.5', 'Infinity', '9007199254740992']) {
      api.id(id)
      await expect(api.mark(api.event)).rejects.toMatchObject({ statusCode: 400 })
      expect(() => api.start(api.event)).toThrow('Invalid sessionId')
      await expect(api.put(api.event)).rejects.toMatchObject({ statusCode: 400 })
    }
    api.id('999')
    api.body({ mode: 'preserve' })
    await expect(api.mark(api.event)).rejects.toMatchObject({ statusCode: 404 })
    api.id(String(sessionId))
    for (const body of [[], 'reset', 1, { mode: 'other' }, { mode: null }]) {
      api.body(body)
      await expect(api.mark(api.event)).rejects.toMatchObject({ statusCode: 400 })
    }
    expect(snapshot()).toEqual(before)
  })

  it('propagates pending-sync conflicts and prevents unsupported route demotions', async () => {
    const api = await routes()
    vi.spyOn(vault, 'writeEntity').mockRejectedValueOnce(new Error('vault unavailable'))
    await expect(applyCombatAttack(db, vault, basicId, sessionId, false)).rejects.toMatchObject({ statusCode: 503 })
    api.body({ mode: 'reset' })
    await expect(api.mark(api.event)).rejects.toMatchObject({ statusCode: 409 })
    expect(db.getSession(sessionId)?.phase).toBe('run')
    for (const phase of ['recap', 'finished']) {
      db.updateSessionPhase(sessionId, phase)
      api.body({ mode: 'preserve' })
      await expect(api.mark(api.event)).rejects.toMatchObject({ statusCode: 409 })
      api.body({ phase: 'prep' })
      await expect(api.put(api.event)).rejects.toMatchObject({ statusCode: 409 })
    }
  })
})
