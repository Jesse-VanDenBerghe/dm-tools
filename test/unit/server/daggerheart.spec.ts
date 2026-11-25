import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import BetterSqlite3 from 'better-sqlite3'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createDatabase, type Database } from '~/server/utils/db'
import { resolveDaggerheartDamage, syncStressVulnerableCondition } from '~/server/utils/daggerheart'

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

  it('starts countdowns at their set value and ticks down', () => {
    const standard = db.createCountdown(sessionId, {
      label: 'Gate falls',
      type: 'standard',
      scope: 'session',
      max: 4,
    })
    expect(standard.current).toBe(4)
    expect(db.tickCountdown(standard.id, 2).countdown.current).toBe(2)
    expect(db.tickCountdown(standard.id, 2).completed).toBe(true)
    expect(db.getCountdown(standard.id)?.current).toBe(0)
  })

  it('resets looping countdowns and changes increasing and decreasing starting values', () => {
    const increasing = db.createCountdown(sessionId, {
      label: 'Gate falls',
      type: 'increasing',
      scope: 'session',
      max: 2,
    })
    db.tickCountdown(increasing.id)
    expect(db.tickCountdown(increasing.id).completed).toBe(true)
    expect(db.getCountdown(increasing.id)?.current).toBe(3)
    expect(db.getCountdown(increasing.id)?.max).toBe(3)
    expect(db.getCountdown(increasing.id)?.completedCount).toBe(1)

    const decreasing = db.createCountdown(sessionId, {
      label: 'Air remaining',
      type: 'decreasing',
      scope: 'session',
      max: 2,
    })
    db.tickCountdown(decreasing.id)
    expect(db.tickCountdown(decreasing.id).countdown.current).toBe(1)
    expect(db.getCountdown(decreasing.id)?.max).toBe(1)
    expect(db.tickCountdown(decreasing.id).countdown.current).toBe(0)
    expect(db.getCountdown(decreasing.id)?.max).toBe(0)

    const looping = db.createCountdown(sessionId, {
      label: 'Patrol',
      type: 'looping',
      scope: 'campaign',
      max: 2,
    })
    db.tickCountdown(looping.id)
    const loopResult = db.tickCountdown(looping.id)
    expect(loopResult.completed).toBe(true)
    expect(loopResult.countdown.current).toBe(2)
    expect(loopResult.countdown.completedCount).toBe(1)
  })

  it('persists watch items, references, and death moves', () => {
    const watch = db.createWatchItem({ sourceSessionId: sessionId, kind: 'reminder', label: 'Ask about the compass' })
    expect(db.listWatchItems()).toHaveLength(1)
    db.resolveWatchItem(watch.id)
    expect(db.listWatchItems()).toHaveLength(0)

    const reference = db.createSessionReference(sessionId, {
      referenceType: 'adversary',
      label: 'Marsh Raider',
      details: 'Hooked Net',
      maxHp: 8,
      maxStress: 3,
      armorSlots: 1,
      evasion: 11,
      thresholdMajor: 7,
      thresholdSevere: 14,
    })
    expect(db.listSessionReferences(sessionId)[0]).toMatchObject({
      id: reference.id,
      maxHp: 8,
      evasion: 11,
      thresholdMajor: 7,
      thresholdSevere: 14,
    })

    const death = db.recordDeathMove(sessionId, {
      combatantName: 'Mara',
      move: 'avoid_death',
      scar: 'Burned hand',
    })
    expect(death.scar).toBe('Burned hand')
  })
})

describe('resolveDaggerheartDamage', () => {
  it('marks 2 HP for Major damage and reduces it by one tier with armor', () => {
    expect(resolveDaggerheartDamage({
      damage: 6,
      thresholdMajor: 6,
      thresholdSevere: 10,
    }).hpLoss).toBe(2)

    expect(resolveDaggerheartDamage({
      damage: 6,
      thresholdMajor: 6,
      thresholdSevere: 10,
      useArmor: true,
      armorAvailable: true,
    }).hpLoss).toBe(1)
  })

  it('honors an explicit tier shortcut when stored thresholds are incomplete', () => {
    expect(resolveDaggerheartDamage({
      damage: 1,
      thresholdMajor: -1,
      thresholdSevere: 3,
      tier: 'major',
    })).toMatchObject({
      tier: 'major',
      hpLoss: 2,
    })
  })

  it('uses thresholds, one armor reduction, and converts stress overflow to one HP', () => {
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
      hpLoss: 3,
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

  it('marks only 1 HP when any amount of Stress overflows', () => {
    expect(resolveDaggerheartDamage({
      damage: 0,
      thresholdMajor: 6,
      thresholdSevere: 10,
      stressDamage: 3,
      currentStress: 6,
      maxStress: 6,
    }).hpLoss).toBe(1)
  })
})

describe('syncStressVulnerableCondition', () => {
  it('adds Vulnerable at full Stress without duplicating conditions', () => {
    expect(syncStressVulnerableCondition('Hidden', 6, 6)).toBe('Hidden,Vulnerable')
    expect(syncStressVulnerableCondition('Hidden,Vulnerable', 6, 6)).toBe('Hidden,Vulnerable')
  })

  it('removes Vulnerable after clearing Stress', () => {
    expect(syncStressVulnerableCondition('Hidden,Vulnerable', 5, 6)).toBe('Hidden')
  })
})

describe('Daggerheart countdown migration', () => {
  it('converts persisted count-up values to remaining ticks', () => {
    const dir = mkdtempSync(join(tmpdir(), 'dm-tools-countdown-'))
    const dbPath = join(dir, 'campaign.db')
    const legacy = new BetterSqlite3(dbPath)
    legacy.exec(`
      CREATE TABLE countdowns (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id INTEGER,
        scene_slug TEXT,
        scope TEXT NOT NULL DEFAULT 'session',
        label TEXT NOT NULL,
        type TEXT NOT NULL DEFAULT 'standard',
        current INTEGER NOT NULL DEFAULT 0,
        max INTEGER NOT NULL DEFAULT 4,
        create_follow_up INTEGER NOT NULL DEFAULT 0,
        completed_count INTEGER NOT NULL DEFAULT 0,
        active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      INSERT INTO countdowns (label, type, current, max) VALUES
        ('Old standard', 'standard', 1, 4),
        ('Old decreasing', 'decreasing', 2, 4);
    `)
    legacy.close()

    const migrated = createDatabase(dbPath)
    try {
      expect(migrated.getCountdown(1)?.current).toBe(3)
      expect(migrated.getCountdown(2)?.current).toBe(2)
    } finally {
      migrated.close()
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
