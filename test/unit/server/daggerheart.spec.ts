import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDatabase, type Database } from '~/server/utils/db'
import { resolveDaggerheartDamage } from '~/server/utils/daggerheart'

describe('Daggerheart live-session state', () => {
  let db: Database
  let sessionId: number

  beforeEach(() => {
    db = createDatabase(':memory:')
    sessionId = db.createSession({ phase: 'run' }).id
  })

  afterEach(() => db.close())

  it('persists campaign Fear across sessions and caps it at 12', () => {
    db.ensureCombatState(sessionId, 4)
    expect(db.getCombatState(sessionId)?.fear).toBe(4)

    db.updateFearHope(sessionId, { fear: 99 })
    expect(db.getCampaignFear()).toBe(12)

    const nextSession = db.createSession({ phase: 'prep' })
    db.ensureCombatState(nextSession.id, 2)
    expect(db.getCombatState(nextSession.id)?.fear).toBe(12)
  })

  it('keeps previously initialized sessions synchronized with campaign Fear', () => {
    db.ensureCombatState(sessionId, 4)
    const otherSession = db.createSession({ phase: 'prep' })
    db.ensureCombatState(otherSession.id, 4)

    db.updateFearHope(sessionId, { fear: 9 })

    expect(db.getCombatState(sessionId)?.fear).toBe(9)
    expect(db.getCombatState(otherSession.id)?.fear).toBe(9)
  })

  it('tracks per-PC Hope and caps it at 6', () => {
    const pc = db.addCombatant(sessionId, {
      name: 'Mara',
      maxHp: 6,
      currentHp: 6,
      isPlayer: true,
      currentHope: 9,
    })
    expect(pc.currentHope).toBe(6)
    db.updateCombatant(pc.id, { currentHope: -3 })
    expect(db.getCombatant(pc.id)?.currentHope).toBe(0)
  })

  it('links structured timeline capture to a follow-up and scene context', () => {
    db.setActiveSceneSlug(sessionId, 'glass-marsh')
    const event = db.addTimelineEvent(sessionId, {
      eventType: 'note_promise',
      content: 'Return the stolen compass',
      noteKind: 'promise',
      sceneSlug: db.getActiveSceneSlug(sessionId),
    })
    const followUp = db.createFollowUp(sessionId, {
      timelineEventId: event.id,
      kind: 'promise',
      content: event.content,
      sceneSlug: 'glass-marsh',
    })

    expect(db.getTimelineEvent(event.id)?.followUpId).toBe(followUp.id)
    expect(db.listFollowUps({ sessionId, statuses: ['open'] })[0].sceneSlug).toBe('glass-marsh')
    expect(db.updateFollowUp(followUp.id, { status: 'deferred' }).status).toBe('deferred')
  })

  it('ticks increasing, decreasing, and looping countdowns', () => {
    const increasing = db.createCountdown(sessionId, {
      label: 'Gate falls',
      type: 'increasing',
      scope: 'session',
      current: 3,
      max: 4,
    })
    expect(db.tickCountdown(increasing.id).completed).toBe(true)
    expect(db.getCountdown(increasing.id)?.current).toBe(4)
    expect(db.tickCountdown(increasing.id).completed).toBe(false)
    expect(db.getCountdown(increasing.id)?.completedCount).toBe(1)

    const decreasing = db.createCountdown(sessionId, {
      label: 'Air remaining',
      type: 'decreasing',
      scope: 'session',
      max: 3,
    })
    expect(db.tickCountdown(decreasing.id).countdown.current).toBe(2)

    const looping = db.createCountdown(sessionId, {
      label: 'Patrol',
      type: 'looping',
      scope: 'campaign',
      current: 1,
      max: 2,
    })
    const loopResult = db.tickCountdown(looping.id)
    expect(loopResult.completed).toBe(true)
    expect(loopResult.countdown.current).toBe(0)
    expect(loopResult.countdown.completedCount).toBe(1)
  })

  it('persists spotlight, watch items, references, and death moves', () => {
    db.addSpotlight(sessionId, { actorType: 'gm', actorName: 'GM' })
    expect(db.listSpotlight(sessionId)[0].actorName).toBe('GM')

    const watch = db.createWatchItem({ sourceSessionId: sessionId, kind: 'reminder', label: 'Ask about the compass' })
    expect(db.listWatchItems()).toHaveLength(1)
    db.resolveWatchItem(watch.id)
    expect(db.listWatchItems()).toHaveLength(0)

    const reference = db.createSessionReference(sessionId, {
      referenceType: 'environment',
      label: 'Flooded archive',
      details: 'Rising water',
    })
    expect(db.listSessionReferences(sessionId)[0].id).toBe(reference.id)

    const death = db.recordDeathMove(sessionId, {
      combatantName: 'Mara',
      move: 'avoid_death',
      scar: 'Burned hand',
    })
    expect(death.scar).toBe('Burned hand')
  })
})

describe('resolveDaggerheartDamage', () => {
  it('uses thresholds, one armor reduction, and converts stress overflow to HP', () => {
    expect(resolveDaggerheartDamage({
      damage: 12,
      thresholdMajor: 6,
      thresholdSevere: 10,
      useArmor: true,
      armorAvailable: true,
      stressDamage: 3,
      currentStress: 5,
      maxStress: 6,
    })).toEqual({
      tier: 'severe',
      hpLoss: 4,
      stressApplied: 1,
      stressOverflow: 2,
      armorUsed: true,
    })
  })

  it('does not spend armor when no HP damage is present', () => {
    expect(resolveDaggerheartDamage({
      damage: 0,
      thresholdMajor: 6,
      thresholdSevere: 10,
      useArmor: true,
      armorAvailable: true,
    }).armorUsed).toBe(false)
  })
})
