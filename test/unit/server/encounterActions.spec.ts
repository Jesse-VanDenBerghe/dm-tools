import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { createDatabase, type Combatant, type Database } from '~/server/utils/db'
import { VaultService } from '~/server/utils/vault'
import { createEncounterAction, applyEncounterAction, getEncounterAction } from '~/server/utils/encounterActions'
import { createCombatAttack, applyCombatAttack } from '~/server/utils/combatAttacks'
import { readEncounterActions } from '~/utils/encounterActions'
import type { EncounterAction, EncounterActionSource } from '~/types/encounterActions'

const ROOT = join(__dirname, '__encounter-actions-test__')
const attack: EncounterAction = { id: 'claws', name: 'Claws', type: 'attack', fearCost: 1, description: 'Slash one target.', trigger: '', modifier: 2, damage: '2d6+3', damageType: 'physical', range: 'melee' }
const manual: EncounterAction = { id: 'rally', name: 'Rally', type: 'action', fearCost: 1, description: 'Mark Stress manually.', trigger: '' }
const reaction: EncounterAction = { ...manual, id: 'retaliate', name: 'Retaliate', type: 'reaction', trigger: 'When hit' }
const passive: EncounterAction = { ...manual, id: 'hidden', name: 'Hidden', type: 'passive' }
const actions = [attack, manual, reaction, passive]

describe('configured encounter actions', () => {
  let db: Database
  let vault: VaultService
  let sessionId: number
  let pc: Combatant
  let enemy: Combatant
  let source: EncounterActionSource
  let environment: EncounterActionSource

  beforeEach(async () => {
    mkdirSync(ROOT, { recursive: true })
    vault = new VaultService(join(ROOT, 'vault'))
    db = createDatabase(':memory:')
    sessionId = db.createSession({ phase: 'run' }).id
    db.startCombat(sessionId)
    db.updateFearHope(sessionId, { fear: 6 })
    await vault.writeEntity('pc', 'hero', { name: 'Hero', max_hp: 6, current_stress: 2, current_hope: 5, armor_slots_used: 1, custom: 'keep' }, 'Biography')
    pc = db.addCombatant(sessionId, { name: 'Hero', maxHp: 6, currentHp: 6, isPlayer: true, pcSlug: 'hero', evasion: 12, thresholdMajor: 6, thresholdSevere: 10, armorSlots: 2 })
    enemy = db.addCombatant(sessionId, { name: 'Raider', maxHp: 6, currentHp: 6, isPlayer: false, statBlock: { actions, attackModifier: 2, attackName: 'Basic', attackDamage: '1', attackDamageType: 'physical', attackRange: 'melee' } })
    source = { kind: 'adversary', combatantId: enemy.id }
    const ref = db.createSessionReference(sessionId, { referenceType: 'environment', label: 'Storm', statBlock: { actions } })
    environment = { kind: 'environment', referenceId: ref.id }
    db.setCombatEnvironmentReferences(sessionId, [ref.id])
  })

  afterEach(() => {
    db.close()
    vi.restoreAllMocks()
    rmSync(ROOT, { recursive: true, force: true })
  })

  function create(actionId = 'claws', from = source, targetId: number | undefined = pc.id, values = [10, 3, 4]) {
    return createEncounterAction(db, { sessionId, source: from, actionId, targetId }, () => values.shift()!)
  }

  it.each(['adversary', 'environment'])('snapshots %s attacks and rolls once; spending/damage wait for Apply', async kind => {
    const draft = create('claws', kind === 'adversary' ? source : environment)
    expect(draft).toMatchObject({ status: 'pending', action: attack, hit: true, attack: { total: 12 }, damage: { total: 10 }, fearBefore: null, fearAfter: null })
    expect(db.getCombatant(pc.id)?.currentHp).toBe(6)
    expect(db.getCampaignFear()).toBe(6)
    expect(db.getTimelineEvents(sessionId)).toEqual([])
    const applied = await applyEncounterAction(db, vault, draft.id, sessionId, true)
    expect(applied).toMatchObject({ status: 'applied', fearBefore: 6, fearAfter: 5, useArmor: true, resolution: { hpLoss: 2, armorUsed: true }, after: { currentHp: 4, armorSlotsUsed: 0 } })
    expect(db.getCampaignFear()).toBe(5)
    expect(db.getCombatant(pc.id)?.currentHp).toBe(4)
    expect(db.getTimelineEvents(sessionId)).toMatchObject([{ eventType: 'combat_action', metadata: { actionId: draft.id }, content: expect.not.stringMatching(/Fear|HP/) }])
    const saved = await vault.readEntity('pc', 'hero')
    expect(saved).toMatchObject({ body: expect.stringContaining('Biography'), data: { current_hp: 4, current_stress: 2, current_hope: 5, armor_slots_used: 1, custom: 'keep' } })
  })

  it.each([
    ['normal', [9], 11, false],
    ['advantage', [1, 15, 3, 4], 17, true],
    ['disadvantage', [15, 1], 3, false],
  ] as const)('supports %s, no damage on miss, but configured Fear still spends', async (advantage, values, total, hit) => {
    const remaining = [...values]
    const roll = vi.fn(() => remaining.shift()!)
    const draft = createEncounterAction(db, { sessionId, source, actionId: 'claws', targetId: pc.id, advantage }, roll)
    expect(draft).toMatchObject({ hit, attack: { total, critical: false } })
    expect(draft.damage === null).toBe(!hit)
    expect(roll).toHaveBeenCalledTimes(values.length)
    await applyEncounterAction(db, vault, draft.id, sessionId, false)
    expect(db.getCampaignFear()).toBe(5)
  })

  it.each(['rally', 'retaliate'])('applies manual %s with optional player/adversary/no target and no freeform effects', async actionId => {
    for (const [from, targetId] of [[source, undefined], [environment, pc.id], [source, enemy.id]] as const) {
      const roll = vi.fn()
      const draft = createEncounterAction(db, { sessionId, source: from, actionId, targetId }, roll)
      expect(draft).toMatchObject({ attack: null, damage: null, hit: null, resolution: null })
      expect(roll).not.toHaveBeenCalled()
      const applied = await applyEncounterAction(db, vault, draft.id, sessionId, false)
      expect(applied).toMatchObject({ status: 'applied', resolution: null })
      expect(db.getCombatant(pc.id)?.currentHp).toBe(6)
      expect(db.getCombatant(enemy.id)?.currentHp).toBe(6)
      expect(db.getCombatant(pc.id)?.currentStress).toBe(0)
    }
    expect(db.getCampaignFear()).toBe(3)
    expect(db.getTimelineEvents(sessionId)).toHaveLength(3)
    expect(db.getTimelineEvents(sessionId)[0]?.content).toContain('manual effects')
  })

  describe('feature steps', () => {
    function leaderWith(features: EncounterAction[], extra: { maxStress?: number } = {}) {
      const leader = db.addCombatant(sessionId, { name: 'Leader', maxHp: 6, currentHp: 6, maxStress: 3, isPlayer: false, statBlock: { actions: features }, ...extra })
      return { kind: 'adversary', combatantId: leader.id } as EncounterActionSource
    }

    it('pays a Stress cost, spotlights the targets, gains Fear and records each line', async () => {
      const tactician: EncounterAction = { ...manual, id: 'tactician', fearCost: 0, cost: { stress: 1 }, steps: [{ do: 'spotlight', who: 'targets' }, { do: 'fear', amount: 1 }, { do: 'condition', who: 'targets', add: 'Restrained' }] }
      const from = leaderWith([tactician])
      const whelp = db.addCombatant(sessionId, { name: 'Whelp', maxHp: 1, currentHp: 1, maxStress: 1, isPlayer: false })
      const draft = createEncounterAction(db, { sessionId, source: from, actionId: 'tactician', targetIds: [whelp.id, enemy.id] })
      const applied = await applyEncounterAction(db, vault, draft.id, sessionId, false)
      expect(db.getCombatant((from as { combatantId: number }).combatantId)?.currentStress).toBe(1)
      expect(db.getCampaignFear()).toBe(7)
      expect(applied.effectResults).toEqual(['Leader marks 1 Stress', 'Spotlight: Whelp, Raider', 'Gain 1 Fear', 'Whelp is Restrained', 'Raider is Restrained'])
      expect(applied.events?.filter(e => e.name === 'condition.gained')).toHaveLength(2)
      expect(db.getTimelineEvents(sessionId)[0]!.content).toContain('Rally -> Whelp, Raider')
    })

    it('lets a down adversary use only features that react to its own defeat', async () => {
      const graves: EncounterAction = { ...manual, id: 'graves', fearCost: 0, when: [{ on: 'defeated' }], steps: [{ do: 'ask', prompt: 'Attack d20+2 vs Evasion' }] }
      const from = leaderWith([graves, { ...manual, id: 'push' }])
      db.updateCombatant((from as { combatantId: number }).combatantId, { currentHp: 0 })
      expect(() => createEncounterAction(db, { sessionId, source: from, actionId: 'push' })).toThrow(expect.objectContaining({ statusCode: 409 }))
      const draft = createEncounterAction(db, { sessionId, source: from, actionId: 'graves', targetIds: [pc.id] })
      const applied = await applyEncounterAction(db, vault, draft.id, sessionId, false)
      expect(applied.reminders).toEqual(['Attack d20+2 vs Evasion'])
    })

    it('refuses a Stress cost the adversary cannot pay, without spending anything', async () => {
      const from = leaderWith([{ ...manual, id: 'push', cost: { stress: 1 } }], { maxStress: 0 })
      const draft = createEncounterAction(db, { sessionId, source: from, actionId: 'push' })
      await expect(applyEncounterAction(db, vault, draft.id, sessionId, false)).rejects.toMatchObject({ statusCode: 409 })
      expect(db.getCampaignFear()).toBe(6)
    })

    it('runs onHit steps only on a hit and reports attack events for reactions', async () => {
      const coup: EncounterAction = { ...attack, id: 'coup', steps: [{ do: 'onHit', then: [{ do: 'mark', what: 'stress', who: 'targets', amount: 1 }] }, { do: 'onMiss', then: [{ do: 'note', text: 'The blade glances off' }] }] }
      const from = leaderWith([coup])
      const missed = createEncounterAction(db, { sessionId, source: from, actionId: 'coup', targetId: pc.id }, () => 1)
      const missResult = await applyEncounterAction(db, vault, missed.id, sessionId, false)
      expect(missResult.effectResults).toEqual(['The blade glances off'])
      expect(missResult.events?.map(e => e.name)).toEqual(['attack.missed'])
      const hit = createEncounterAction(db, { sessionId, source: from, actionId: 'coup', targetId: pc.id }, () => 15)
      const hitResult = await applyEncounterAction(db, vault, hit.id, sessionId, false)
      // the test PC has no Stress slots, so the marked Stress becomes 1 HP (33 damage is Severe: 3 HP, then 1 more)
      expect(hitResult.effectResults).toEqual(['Hero marks 1 HP (Stress full)'])
      expect(db.getCombatant(pc.id)?.currentHp).toBe(2)
      expect(hitResult.events?.[0]).toMatchObject({ name: 'attack.hit', actorId: (from as { combatantId: number }).combatantId, facts: expect.arrayContaining(['target:pc']) })
      expect(hitResult.events?.map(e => e.name)).toContain('damage.dealt')
      expect((await vault.readEntity('pc', 'hero')).data).toMatchObject({ current_hp: 2, current_stress: 2 })
    })

    it('keeps target steps off a missed attack unless they are under onMiss', async () => {
      const seax: EncounterAction = { ...attack, id: 'seax', steps: [
        { do: 'damage', who: 'targets', amount: 5 }, { do: 'fear', amount: 1 },
        { do: 'onMiss', then: [{ do: 'mark', what: 'stress', who: 'targets' }] },
      ] }
      const from = leaderWith([seax])
      const missed = await applyEncounterAction(db, vault, createEncounterAction(db, { sessionId, source: from, actionId: 'seax', targetId: pc.id }, () => 1).id, sessionId, false)
      expect(missed.effectResults).toEqual(['Gain 1 Fear', 'Hero marks 1 HP (Stress full)'])
      expect(db.getTimelineEvents(sessionId).at(-1)!.content).toMatch(/· miss$/)
    })

    it('needs a reaction roll result per target and branches on it', async () => {
      const eruption: EncounterAction = { ...manual, id: 'eruption', fearCost: 0, check: { trait: 'Agility' }, steps: [
        { do: 'onFail', then: [{ do: 'condition', who: 'targets', add: 'Vulnerable' }] },
        { do: 'onSuccess', then: [{ do: 'mark', what: 'stress', who: 'targets' }] },
      ] }
      const from = leaderWith([eruption])
      const draft = createEncounterAction(db, { sessionId, source: from, actionId: 'eruption', targetIds: [pc.id, enemy.id] })
      await expect(applyEncounterAction(db, vault, draft.id, sessionId, false, { outcomes: { [pc.id]: 'fail' } })).rejects.toMatchObject({ statusCode: 400, statusMessage: expect.stringContaining('Raider') })
      const applied = await applyEncounterAction(db, vault, draft.id, sessionId, false, { outcomes: { [pc.id]: 'fail', [enemy.id]: 'success' } })
      expect(applied.effectResults).toEqual(['Hero is Vulnerable', 'Raider marks 1 HP (Stress full)'])
    })

    it('runs the chosen option and rolls dice inside steps', async () => {
      const acid: EncounterAction = { ...manual, id: 'acid', fearCost: 0, steps: [
        { do: 'damage', who: 'targets', amount: '2d6', type: 'physical' },
        { do: 'choose', prompt: 'Can the target mark an Armor Slot?', options: [
          { label: 'Yes', then: [{ do: 'mark', what: 'armor', who: 'targets' }] },
          { label: 'No', then: [{ do: 'mark', what: 'hp', who: 'targets' }, { do: 'fear', amount: 1 }] },
        ] },
      ] }
      const from = leaderWith([acid])
      const draft = createEncounterAction(db, { sessionId, source: from, actionId: 'acid', targetIds: [pc.id] })
      await expect(applyEncounterAction(db, vault, draft.id, sessionId, false)).rejects.toMatchObject({ statusCode: 400 })
      const applied = await applyEncounterAction(db, vault, draft.id, sessionId, false, { choices: { 1: 1 } }, () => 3)
      // 2d6 = 6 damage vs Major 6 -> 2 HP, then 1 more HP
      expect(applied.effectResults).toEqual(['Hero takes 6 (2d6) physical damage, marks 2 HP', 'Can the target mark an Armor Slot? No', 'Hero marks 1 HP', 'Gain 1 Fear'])
      expect(db.getCombatant(pc.id)?.currentHp).toBe(3)
    })

    it('splits targets on an if about the target, and marks HP when Stress is full', async () => {
      const finish: EncounterAction = { ...manual, id: 'finish', fearCost: 0, steps: [
        { do: 'if', test: 'target:condition:vulnerable', then: [{ do: 'mark', what: 'stress', who: 'targets', amount: 2 }], else: [{ do: 'note', text: 'Not vulnerable' }] },
      ] }
      const from = leaderWith([finish])
      db.updateCombatant(enemy.id, { conditions: 'Vulnerable' })
      const draft = createEncounterAction(db, { sessionId, source: from, actionId: 'finish', targetIds: [pc.id, enemy.id] })
      const applied = await applyEncounterAction(db, vault, draft.id, sessionId, false)
      expect(applied.effectResults).toEqual(['Not vulnerable', 'Raider marks 1 HP (Stress full)'])
      expect(db.getCombatant(enemy.id)?.currentHp).toBe(5)
    })

    it('summons copies of an adversary template into the fight', async () => {
      await vault.writeEntity('adversary', 'heath-whelp', { name: 'Heath-Whelp', tier: 1, role: 'minion', difficulty: 10, maxHp: 1, maxStress: 1, thresholdMajor: 3, thresholdSevere: 6, attackModifier: 0, attackName: 'Bite', attackRange: 'melee', attackDamage: '1', attackDamageType: 'physical', motivesTactics: 'Swarm', experiences: '' }, '')
      const from = leaderWith([{ ...manual, id: 'more', fearCost: 0, steps: [{ do: 'summon', slug: 'heath-whelp', count: 3 }] }])
      const draft = createEncounterAction(db, { sessionId, source: from, actionId: 'more' })
      const applied = await applyEncounterAction(db, vault, draft.id, sessionId, false)
      expect(db.getCombatants(sessionId).filter(c => c.name === 'Heath-Whelp')).toHaveLength(3)
      expect(applied.effectResults).toEqual(['3 Heath-Whelps join the fight'])
    })

    it('limits uses per fight and records a stop step', async () => {
      const warning: EncounterAction = { ...manual, id: 'warning', fearCost: 0, uses: { max: 1, per: 'combat' }, when: [{ on: 'attack.declared', who: 'self' }],
        steps: [{ do: 'mark', what: 'stress', who: 'targets' }, { do: 'if', test: { not: 'source:hp:marked' }, then: [{ do: 'stop' }] }] }
      const from = leaderWith([warning])
      const first = createEncounterAction(db, { sessionId, source: from, actionId: 'warning', targetIds: [enemy.id] })
      const applied = await applyEncounterAction(db, vault, first.id, sessionId, false)
      expect(applied.stopped).toBe(true)
      expect(applied.effectResults).toEqual(['Raider marks 1 HP (Stress full)', 'The attack does not happen'])
      expect(() => createEncounterAction(db, { sessionId, source: from, actionId: 'warning', targetIds: [enemy.id] })).toThrow(/used up/)
    })

    it('gives combat copies the features of a template saved mid-fight', () => {
      const mother = db.addCombatant(sessionId, { name: 'White Mother', maxHp: 4, currentHp: 4, isPlayer: false, sourceSlug: 'white-mother', sourceType: 'adversary', statBlock: { name: 'White Mother', actions: [manual] } })
      const ref = db.createSessionReference(sessionId, { referenceType: 'adversary', label: 'White Mother', sourceEntitySlug: 'white-mother', statBlock: { actions: [] } })
      const flee: EncounterAction = { ...manual, id: 'flee', when: [{ on: 'hp.marked', who: 'self' }], steps: [{ do: 'ask', prompt: 'Flee' }] }
      db.syncTemplateActions('adversary', 'white-mother', [flee])
      expect(db.getCombatant(mother.id)?.statBlock).toEqual({ name: 'White Mother', actions: [flee] })
      expect(db.listSessionReferences(sessionId).find(r => r.id === ref.id)?.statBlock).toEqual({ actions: [flee] })
      // an NPC with the same slug is a different template
      db.syncTemplateActions('npc', 'white-mother', [])
      expect(db.getCombatant(mother.id)?.statBlock?.actions).toEqual([flee])
    })

    it('returns the reminders that ran, skipping ones on a branch that did not', async () => {
      const hamstring: EncounterAction = { ...attack, id: 'hamstring', steps: [{ do: 'onHit', then: [{ do: 'ask', prompt: 'Disadvantage on their next Agility roll' }] }, { do: 'ask', prompt: 'She circles back' }] }
      const from = leaderWith([hamstring])
      const missed = await applyEncounterAction(db, vault, createEncounterAction(db, { sessionId, source: from, actionId: 'hamstring', targetId: pc.id }, () => 1).id, sessionId, false)
      expect(missed.reminders).toEqual(['She circles back'])
      const hit = await applyEncounterAction(db, vault, createEncounterAction(db, { sessionId, source: from, actionId: 'hamstring', targetId: pc.id }, () => 15).id, sessionId, false)
      expect(hit.reminders).toEqual(['Disadvantage on their next Agility roll', 'She circles back'])
    })

    it('rejects invalid edited steps and unknown summons without spending Fear', async () => {
      expect(() => createEncounterAction(db, { sessionId, source, actionId: 'rally', steps: [{ do: 'explode' } as never] })).toThrow(/step/)
      const draft = createEncounterAction(db, { sessionId, source, actionId: 'rally', steps: [{ do: 'summon', slug: 'nobody', count: 1 }] })
      await expect(applyEncounterAction(db, vault, draft.id, sessionId, false)).rejects.toMatchObject({ statusCode: 404 })
      expect(db.getCampaignFear()).toBe(6)
    })
  })

  it('rejects passive execution for both sources and manual armor', async () => {
    for (const from of [source, environment]) expect(() => create('hidden', from)).toThrow('reference-only')
    const draft = create('rally')
    await expect(applyEncounterAction(db, vault, draft.id, sessionId, true)).rejects.toThrow('only supported for attacks')
    expect(db.getCampaignFear()).toBe(6)
    expect(db.getTimelineEvents(sessionId)).toEqual([])
  })

  it('allows manual reference targets that are down, without changing their HP', async () => {
    db.updateCombatant(pc.id, { currentHp: 0 })
    expect(() => create()).toThrow('Down combatants')
    const draft = create('retaliate')
    await applyEncounterAction(db, vault, draft.id, sessionId, false)
    expect(db.getCombatant(pc.id)?.currentHp).toBe(0)
    expect(db.getTimelineEvents(sessionId)).toHaveLength(1)
  })

  it('preserves cost 0 and defaults omitted cost to 1 without double-charging configured attacks', async () => {
    const withCosts = [manual, { ...manual, id: 'free', fearCost: 0 }, { id: 'default', name: 'Default', type: 'action', description: '', trigger: '' }]
    const freeEnemy = db.addCombatant(sessionId, { name: 'Free', maxHp: 6, currentHp: 6, isPlayer: false, statBlock: { actions: withCosts } })
    const from = { kind: 'adversary', combatantId: freeEnemy.id } as const
    expect((await applyEncounterAction(db, vault, create('free', from).id, sessionId, false)).fearAfter).toBe(6)
    expect(create('default', from).action.fearCost).toBe(1)
    await applyEncounterAction(db, vault, create('default', from).id, sessionId, false)
    const basic = createCombatAttack(db, { sessionId, attackerId: enemy.id, targetId: pc.id, actionId: 'standard' }, () => 10)
    await applyCombatAttack(db, vault, basic.id, sessionId, false)
    expect(db.getCampaignFear()).toBe(4)
  })

  it('blocks insufficient Fear without changing any state, then allows the same draft after replenishment', async () => {
    db.updateFearHope(sessionId, { fear: 0 })
    const draft = create()
    await expect(applyEncounterAction(db, vault, draft.id, sessionId, false)).rejects.toThrow('Insufficient Fear')
    expect(db.getCampaignFear()).toBe(0)
    expect(db.getCombatant(pc.id)?.currentHp).toBe(6)
    expect(getEncounterAction(db, draft.id, sessionId).status).toBe('pending')
    expect(db.getTimelineEvents(sessionId)).toEqual([])
    db.updateFearHope(sessionId, { fear: 1 })
    await applyEncounterAction(db, vault, draft.id, sessionId, false)
    expect(db.getCampaignFear()).toBe(0)
  })

  it('rolls back Fear, HP and timeline when persistence fails inside the transaction', async () => {
    const draft = create()
    const save = vi.spyOn(db, 'saveEncounterAction').mockImplementationOnce(() => { throw new Error('write failed') })
    await expect(applyEncounterAction(db, vault, draft.id, sessionId, false)).rejects.toThrow('write failed')
    expect(db.getCampaignFear()).toBe(6)
    expect(db.getCombatant(pc.id)?.currentHp).toBe(6)
    expect(db.getTimelineEvents(sessionId)).toEqual([])
    expect(getEncounterAction(db, draft.id, sessionId).status).toBe('pending')
    save.mockRestore()
    await applyEncounterAction(db, vault, draft.id, sessionId, false)
    expect(db.getCampaignFear()).toBe(5)
  })

  it('serializes concurrent duplicate Apply and blocks changing armor on replay', async () => {
    const draft = create()
    const records = await Promise.all(Array.from({ length: 4 }, () => applyEncounterAction(db, vault, draft.id, sessionId, true)))
    expect(records.every(record => JSON.stringify(record) === JSON.stringify(records[0]))).toBe(true)
    expect(db.getCombatant(pc.id)?.currentHp).toBe(4)
    expect(db.getCampaignFear()).toBe(5)
    expect(db.getTimelineEvents(sessionId)).toHaveLength(1)
    await expect(applyEncounterAction(db, vault, draft.id, sessionId, false)).rejects.toThrow('different armor choice')
  })

  it('serializes concurrent distinct manual actions against the global campaign Fear pool', async () => {
    db.updateFearHope(sessionId, { fear: 1 })
    const first = create('rally')
    const second = create('retaliate', environment)
    const results = await Promise.allSettled([applyEncounterAction(db, vault, first.id, sessionId, false), applyEncounterAction(db, vault, second.id, sessionId, false)])
    expect(results.map(result => result.status)).toEqual(['fulfilled', 'rejected'])
    expect(db.getCampaignFear()).toBe(0)
    expect(db.getTimelineEvents(sessionId)).toHaveLength(1)
  })

  it('updates the persistent campaign pool and every session combat pool together', async () => {
    const otherSession = db.createSession({ phase: 'run' }).id
    db.startCombat(otherSession)
    const draft = create('rally')
    db.updateFearHope(otherSession, { fear: 2 })
    const applied = await applyEncounterAction(db, vault, draft.id, sessionId, false)
    expect(applied).toMatchObject({ fearBefore: 2, fearAfter: 1 })
    expect(db.getCampaignFear()).toBe(1)
    expect(db.getCombatState(sessionId)?.fear).toBe(1)
    expect(db.getCombatState(otherSession)?.fear).toBe(1)
  })

  it('permits explicitly free actions with an empty Fear pool', async () => {
    const free = db.addCombatant(sessionId, { name: 'Free', maxHp: 6, currentHp: 6, isPlayer: false, statBlock: { actions: [{ ...manual, fearCost: 0 }] } })
    db.updateFearHope(sessionId, { fear: 0 })
    const draft = create('rally', { kind: 'adversary', combatantId: free.id })
    expect(await applyEncounterAction(db, vault, draft.id, sessionId, false)).toMatchObject({ fearBefore: 0, fearAfter: 0 })
    expect(db.getTimelineEvents(sessionId)[0]!.content).not.toContain('Fear spent')
  })

  it('rejects malformed saved action lists rather than silently dropping invalid entries', () => {
    const malformed = db.addCombatant(sessionId, { name: 'Malformed', maxHp: 6, currentHp: 6, isPlayer: false, statBlock: { actions: [manual, { ...reaction, fearCost: '1' }] } })
    expect(() => create('rally', { kind: 'adversary', combatantId: malformed.id })).toThrow('Invalid encounter action')
    expect(db.getCampaignFear()).toBe(6)
    expect(db.getTimelineEvents(sessionId)).toEqual([])
  })

  it('keeps applied history and idempotent replay after source/target removal and combat ending', async () => {
    const draft = create()
    const applied = await applyEncounterAction(db, vault, draft.id, sessionId, false)
    db.removeCombatant(enemy.id)
    db.removeCombatant(pc.id)
    db.endCombat(sessionId)
    expect(getEncounterAction(db, draft.id, sessionId)).toEqual(applied)
    expect(await applyEncounterAction(db, vault, draft.id, sessionId, false)).toEqual(applied)
    expect(db.getCampaignFear()).toBe(5)
    expect(db.getTimelineEvents(sessionId)).toHaveLength(1)
  })

  it('keeps immutable environment history after its reference is deleted', async () => {
    const draft = create('rally', environment)
    const applied = await applyEncounterAction(db, vault, draft.id, sessionId, false)
    db.deleteSessionReference((environment as { referenceId: number }).referenceId)
    expect(await applyEncounterAction(db, vault, draft.id, sessionId, false)).toEqual(applied)
    expect(getEncounterAction(db, draft.id, sessionId).sourceName).toBe('Storm')
  })

  it('rejects pending actions from ended/restarted combats', async () => {
    const draft = create('rally')
    db.endCombat(sessionId)
    await expect(applyEncounterAction(db, vault, draft.id, sessionId, false)).rejects.toThrow('not active')
    db.startCombat(sessionId)
    await expect(applyEncounterAction(db, vault, draft.id, sessionId, false)).rejects.toThrow('earlier combat')
    expect(db.getCampaignFear()).toBe(6)
  })

  it.each(['currentHp', 'evasion', 'thresholdMajor', 'thresholdSevere', 'conditions'] as const)('rejects stale PC %s without spending', async field => {
    const draft = create()
    if (field === 'evasion' || field === 'thresholdMajor' || field === 'thresholdSevere') db.syncPcCombatant('hero', { [field]: 20 })
    else db.updateCombatant(pc.id, { [field]: field === 'conditions' ? 'Poisoned' : 5 })
    await expect(applyEncounterAction(db, vault, draft.id, sessionId, false)).rejects.toThrow('Target changed')
    expect(db.getCampaignFear()).toBe(6)
    expect(db.getTimelineEvents(sessionId)).toEqual([])
  })

  it('allows independent PC Hope/Stress/armor bookkeeping and writes HP only', async () => {
    const draft = create()
    db.updateCombatant(pc.id, { currentHope: 5, currentStress: 3, armorSlotsUsed: 1 })
    await applyEncounterAction(db, vault, draft.id, sessionId, true)
    expect(db.getCombatant(pc.id)).toMatchObject({ currentHope: 5, currentStress: 3, armorSlotsUsed: 1, currentHp: 4 })
    expect((await vault.readEntity('pc', 'hero')).data).toMatchObject({ current_hope: 5, current_stress: 2, armor_slots_used: 1, current_hp: 4 })
  })

  it('rejects changed or removed pending adversary sources', async () => {
    const draft = create('rally')
    db.updateCombatant(enemy.id, { currentHp: 5 })
    await expect(applyEncounterAction(db, vault, draft.id, sessionId, false)).rejects.toThrow('Source changed')
    db.removeCombatant(enemy.id)
    await expect(applyEncounterAction(db, vault, draft.id, sessionId, false)).rejects.toThrow('not found')
    expect(db.getCampaignFear()).toBe(6)
  })

  it('validates active environment membership on Create and Apply', async () => {
    const draft = create('rally', environment)
    db.setCombatEnvironmentReferences(sessionId, [])
    expect(() => create('rally', environment)).toThrow('not active')
    await expect(applyEncounterAction(db, vault, draft.id, sessionId, false)).rejects.toThrow('not active')
    db.setCombatEnvironmentReferences(sessionId, [(environment as { referenceId: number }).referenceId])
    db.deleteSessionReference((environment as { referenceId: number }).referenceId)
    await expect(applyEncounterAction(db, vault, draft.id, sessionId, false)).rejects.toThrow('not found')
    expect(db.getCampaignFear()).toBe(6)
  })

  it('rejects wrong session/campaign lookups, sources, targets and non-running sessions', async () => {
    const draft = create()
    const otherSession = db.createSession({ phase: 'run' }).id
    db.startCombat(otherSession)
    expect(() => getEncounterAction(db, draft.id, otherSession)).toThrow('not found')
    expect(() => createEncounterAction(db, { sessionId: otherSession, source, actionId: 'claws', targetId: pc.id })).toThrow('this session')
    expect(() => createEncounterAction(db, { sessionId: otherSession, source: environment, actionId: 'rally' })).toThrow('not found')
    const stranger = db.addCombatant(otherSession, { name: 'Stranger', maxHp: 6, currentHp: 6, isPlayer: true })
    expect(() => create('claws', source, stranger.id)).toThrow('this session')
    const otherDb = createDatabase(':memory:')
    try { expect(() => getEncounterAction(otherDb, draft.id, sessionId)).toThrow('not found') } finally { otherDb.close() }
    db.updateSessionPhase(sessionId, 'recap')
    expect(() => create()).toThrow('not active')
    await expect(applyEncounterAction(db, vault, draft.id, sessionId, false)).rejects.toThrow('not active')
  })

  it('rejects malformed input, player sources, down sources, nonplayer attack targets and absent configured actions', () => {
    expect(() => create('standard')).toThrow('not found')
    expect(() => create('claws', source, enemy.id)).toThrow('player target')
    expect(() => createEncounterAction(db, { sessionId, source, actionId: 'claws' })).toThrow('player target')
    expect(() => create('rally', { kind: 'adversary', combatantId: pc.id })).toThrow('adversary')
    expect(() => createEncounterAction(db, { sessionId, source, actionId: 'claws', advantage: 'bad' as never })).toThrow('advantage')
    expect(() => createEncounterAction(db, { sessionId, source: { kind: 'invalid' } as never, actionId: 'rally' })).toThrow('source kind')
    expect(() => createEncounterAction(db, { sessionId: -1, source, actionId: 'rally' })).toThrow('sessionId')
    db.updateCombatant(enemy.id, { currentHp: 0 })
    expect(() => create('rally')).toThrow('Down adversaries')
  })

  it('records actual capped HP loss and a single down event', async () => {
    db.updateCombatant(pc.id, { currentHp: 1 })
    const draft = create()
    const applied = await applyEncounterAction(db, vault, draft.id, sessionId, false)
    expect(applied.after?.currentHp).toBe(0)
    expect(db.getTimelineEvents(sessionId).map(event => event.eventType)).toEqual(['combat_action', 'combatant_down'])
    expect(db.getTimelineEvents(sessionId)[0]?.content).not.toMatch(/HP|Fear/)
    await applyEncounterAction(db, vault, draft.id, sessionId, false)
    expect(db.getTimelineEvents(sessionId)).toHaveLength(2)
  })

  it('durably retries PC sync after reopen/removal without double Fear, timeline or damage', async () => {
    db.close()
    db = createDatabase(join(ROOT, 'campaign.db'))
    sessionId = db.createSession({ phase: 'run' }).id
    db.startCombat(sessionId)
    db.updateFearHope(sessionId, { fear: 6 })
    pc = db.addCombatant(sessionId, { name: 'Hero', isPlayer: true, pcSlug: 'hero', maxHp: 6, currentHp: 6, evasion: 12, thresholdMajor: 6, thresholdSevere: 10 })
    enemy = db.addCombatant(sessionId, { name: 'Raider', isPlayer: false, maxHp: 6, currentHp: 6, statBlock: { actions } })
    source = { kind: 'adversary', combatantId: enemy.id }
    const draft = create()
    const write = vi.spyOn(vault, 'writeEntity')
      .mockRejectedValueOnce(new Error('disk unavailable'))
      .mockRejectedValueOnce(new Error('disk still unavailable'))
    await expect(applyEncounterAction(db, vault, draft.id, sessionId, false)).rejects.toMatchObject({ statusCode: 503, data: { actionId: draft.id, applied: true, pcSyncPending: true } })
    expect(getEncounterAction(db, draft.id, sessionId)).toMatchObject({ status: 'applied', pcSyncPending: true, fearAfter: 5 })
    expect(db.getCombatant(pc.id)?.currentHp).toBe(3)
    await expect(applyEncounterAction(db, vault, draft.id, sessionId, false)).rejects.toMatchObject({ statusCode: 503, data: { actionId: draft.id, applied: true } })
    expect(db.getCombatant(pc.id)?.currentHp).toBe(3)
    expect(db.getCampaignFear()).toBe(5)
    expect(db.getTimelineEvents(sessionId)).toHaveLength(1)
    db.removeCombatant(enemy.id)
    db.removeCombatant(pc.id)
    db.endCombat(sessionId)
    db.close()
    db = createDatabase(join(ROOT, 'campaign.db'))
    const applied = await applyEncounterAction(db, vault, draft.id, sessionId, false)
    expect(applied.pcSyncPending).toBeUndefined()
    expect(db.getCampaignFear()).toBe(5)
    expect(db.getTimelineEvents(sessionId)).toHaveLength(1)
    expect(write).toHaveBeenCalledTimes(3)
    expect((await vault.readEntity('pc', 'hero')).data.current_hp).toBe(3)
  })

  it('an old outbox retry uses newer live HP instead of overwriting later damage', async () => {
    const first = create()
    const write = vi.spyOn(vault, 'writeEntity').mockRejectedValueOnce(new Error('disk unavailable'))
    await expect(applyEncounterAction(db, vault, first.id, sessionId, true)).rejects.toMatchObject({ statusCode: 503 })
    const second = create()
    await applyEncounterAction(db, vault, second.id, sessionId, true)
    await applyEncounterAction(db, vault, first.id, sessionId, true)
    expect(db.getCombatant(pc.id)?.currentHp).toBe(2)
    expect((await vault.readEntity('pc', 'hero')).data.current_hp).toBe(2)
    expect(db.getCampaignFear()).toBe(4)
    expect(db.getTimelineEvents(sessionId)).toHaveLength(2)
    expect(write).toHaveBeenCalledTimes(3)
  })
})

describe('encounter action validation', () => {
  it('normalizes omitted Fear, keeps explicit zero, and supports missing legacy actions', () => {
    expect(readEncounterActions({})).toEqual([])
    const { fearCost: _, ...defaultCost } = manual
    expect(readEncounterActions({ actions: [defaultCost, { ...manual, id: 'free', fearCost: 0 }] }).map(item => item.fearCost)).toEqual([1, 0])
  })

  it.each([
    { actions: null }, { actions: {} }, { actions: [null] }, { actions: [manual, manual] },
    { actions: [{ ...manual, id: 'standard' }] }, { actions: [{ ...manual, id: '../escape' }] },
    ...[-1, 13, 1.5, '1', null].map(fearCost => ({ actions: [{ ...manual, fearCost }] })),
    { actions: [{ ...manual, type: 'special' }] }, { actions: [{ ...manual, name: '' }] },
    { actions: [{ ...manual, description: 1 }] }, { actions: [{ ...manual, trigger: undefined }] },
    { actions: [{ ...attack, modifier: '2' }] }, { actions: [{ ...attack, modifier: 101 }] },
    ...['101d6', '1d1001', '1000001', '0d6', 'd0', '1d6 text', ''].map(damage => ({ actions: [{ ...attack, damage }] })),
    { actions: [{ ...attack, damageType: 'fire' }] }, { actions: [{ ...attack, range: 1 }] },
  ])('rejects malformed saved actions instead of dropping them: %j', data => {
    expect(() => readEncounterActions(data)).toThrow('Invalid encounter action')
  })

  it.each(['adversary', 'environment'])('normalizes and validates %s actions at the vault write boundary', async type => {
    const root = join(ROOT, type)
    const vault = new VaultService(root)
    const template = type === 'adversary'
      ? { name: 'Test', tier: 1, role: 'standard', difficulty: 10, maxHp: 6, maxStress: 3, thresholdMajor: 6, thresholdSevere: 10, attackModifier: 2, attackName: '', attackRange: 'melee', attackDamage: '', attackDamageType: 'physical', motivesTactics: '', experiences: '' }
      : { name: 'Test', tier: 1, environmentType: 'event', difficulty: 10, impulses: '', potentialAdversaries: '' }
    const { fearCost: _, ...defaultCost } = manual
    try {
      await vault.writeEntity(type, 'test', { ...template, actions: [defaultCost] }, 'Body')
      expect((await vault.readEntity(type, 'test')).data.actions).toEqual([manual])
      await expect(vault.writeEntity(type, 'test', { actions: [{ ...manual, fearCost: -1 }] })).rejects.toMatchObject({ statusCode: 400 })
      expect((await vault.readEntity(type, 'test')).data.actions).toEqual([manual])
    } finally {
      rmSync(ROOT, { recursive: true, force: true })
    }
  })
})
