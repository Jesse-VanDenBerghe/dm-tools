import { describe, expect, it } from 'vitest'
import { choosePaths, describeFeature, describeSteps, evalPredicate, readEncounterActions, readSteps, stepsUseTargets } from '~/utils/encounterActions'
import { eventBeforeAttack, eventsFromAttack, eventsFromChange, findOffers } from '~/utils/featureOffers'
import type { CombatAttackRecord } from '~/types/combat'
import type { EncounterAction } from '~/types/encounterActions'

const momentum: EncounterAction = { id: 'momentum', name: 'Momentum', type: 'reaction', fearCost: 0, description: '', trigger: '', when: [{ on: 'attack.hit', who: 'self', if: 'target:pc' }], steps: [{ do: 'fear', amount: 1 }] }

describe('feature rules', () => {
  it('validates nested steps and rejects unknown ones', () => {
    expect(readSteps([{ do: 'onHit', then: [{ do: 'damage', amount: '2d6 + 12', type: 'physical' }] }])).toEqual([{ do: 'onHit', then: [{ do: 'damage', who: 'targets', amount: '2d6+12', type: 'physical' }] }])
    expect(() => readSteps([{ do: 'explode' }])).toThrow(/step/)
    expect(() => readSteps([{ do: 'choose', prompt: 'One?', options: [{ label: 'Only', then: [] }] }])).toThrow(/options/)
    expect(() => readEncounterActions({ actions: [{ ...momentum, when: [{ on: 'teatime' }] }] })).toThrow(/when event/)
  })

  it('describes a feature in plain lines, indenting branches', () => {
    const coup: EncounterAction = { id: 'coup', name: 'Coup', type: 'attack', fearCost: 1, description: '', trigger: '', modifier: 2, damage: '2d6+12', damageType: 'physical',
      if: 'target:condition:vulnerable', targets: { pick: 'one', side: 'pc', range: 'Close' },
      steps: [{ do: 'onHit', then: [{ do: 'mark', what: 'stress', who: 'targets', amount: 1 }] }] }
    expect(describeFeature(coup)).toEqual(['Attack: +2 to hit, 2d6+12 physical damage on a hit', 'Only if the target is Vulnerable', 'Targets: one PC within Close', 'On a hit:', '  The target marks 1 Stress'])
    expect(describeFeature(momentum, { source: 'Þorkell' })).toEqual(['When this adversary hits with an attack, if the target is a PC', 'Gain 1 Fear'])
  })

  it('gives every choose step a stable path and evaluates predicates', () => {
    const steps = readSteps([{ do: 'note', text: 'x' }, { do: 'onHit', then: [{ do: 'choose', prompt: 'A?', options: [{ label: 'a', then: [{ do: 'choose', prompt: 'B?', options: [{ label: 'b', then: [] }, { label: 'c', then: [] }] }] }, { label: 'd', then: [] }] }] }])
    expect(choosePaths(steps).map(c => c.path)).toEqual(['1.then.0', '1.then.0.options.0.then.0'])
    expect(evalPredicate({ and: ['target:pc', { not: 'target:condition:hidden' }] }, new Set(['target:pc']))).toBe(true)
  })

  it('offers a reaction when its trigger matches an attack, and not for other attackers', () => {
    const record = { status: 'applied', hit: true, attacker: { id: 9, isPlayer: false }, target: { id: 1, isPlayer: true, conditions: '', currentHp: 6, currentStress: 0, maxStress: 3 }, after: null, resolution: { tier: 'major', hpLoss: 2 } } as unknown as CombatAttackRecord
    const events = eventsFromAttack(record)
    expect(events.map(e => e.name)).toEqual(['attack.hit', 'damage.dealt', 'hp.marked'])
    const reactor = (id: number) => ({ source: { kind: 'adversary', combatantId: id } as const, combatantId: id, name: `A${id}`, statBlock: { actions: [momentum] } })
    expect(findOffers(events, [reactor(9), reactor(7)]).map(o => o.sourceName)).toEqual(['A9'])
  })

  it('offers a before-attack feature once per fight, with the attacker facts', () => {
    const warning: EncounterAction = { id: 'warning', name: "Mother's Warning", type: 'passive', fearCost: 0, description: '', trigger: '', uses: { max: 1, per: 'combat' },
      when: [{ on: 'attack.declared', who: 'self' }], steps: [{ do: 'stop' }] }
    const mother = { id: 5, isPlayer: false, conditions: '', currentHp: 7, maxHp: 7, currentStress: 0, maxStress: 3 }
    const pc = { id: 1, isPlayer: true, conditions: '', currentHp: 6, maxHp: 6, currentStress: 0, maxStress: 3 }
    const event = eventBeforeAttack(mother, pc)
    expect(event).toMatchObject({ name: 'attack.declared', actorId: 5, targetId: 1, facts: expect.arrayContaining(['source:adversary', 'target:pc']) })
    const reactor = { source: { kind: 'adversary', combatantId: 5 } as const, combatantId: 5, name: 'White Mother', statBlock: { actions: [warning] } }
    expect(findOffers([event], [reactor])).toHaveLength(1)
    expect(findOffers([event], [{ ...reactor, usage: { warning: 1 } }])).toHaveLength(0)
    expect(describeFeature(warning)).toEqual(['When this adversary is about to attack', 'Once per fight', 'The attack does not happen'])
    expect(describeSteps([{ do: 'if', test: { not: 'source:hp:marked' }, then: [{ do: 'stop' }] }])).toEqual(['If this adversary has not been hit yet:', '  The attack does not happen'])
  })

  it('knows when steps need targets', () => {
    expect(stepsUseTargets(readSteps([{ do: 'ask', prompt: 'Flee' }, { do: 'fear', amount: 1 }, { do: 'mark', what: 'stress', who: 'source' }]))).toBe(false)
    expect(stepsUseTargets(readSteps([{ do: 'onHit', then: [{ do: 'damage', amount: 3 }] }]))).toBe(true)
    expect(stepsUseTargets(readSteps([{ do: 'if', test: { not: 'target:pc' }, then: [] }]))).toBe(true)
  })

  it('turns hand changes on a card into events', () => {
    const before = { id: 5, isPlayer: false, conditions: 'Hidden', currentHp: 1, maxHp: 4, currentStress: 1, maxStress: 2 }
    const events = eventsFromChange(before, { ...before, currentHp: 0, currentStress: 2, conditions: 'Hidden,Vulnerable' })
    expect(events.map(e => e.name)).toEqual(['hp.marked', 'stress.marked', 'condition.gained', 'defeated'])
    expect(events[2]!.facts).toContain('event:condition:vulnerable')
    expect(eventsFromChange(before, { ...before, currentHp: 2 })).toEqual([])
  })
})

describe('actsWhileDown', () => {
  it('is true only for features triggered by their own defeat', async () => {
    const { actsWhileDown } = await import('~/utils/encounterActions')
    expect(actsWhileDown({ when: [{ on: 'defeated' }] })).toBe(true)
    expect(actsWhileDown({ when: [{ on: 'defeated', who: 'self' }] })).toBe(true)
    expect(actsWhileDown({ when: [{ on: 'defeated', who: 'ally' }] })).toBe(false)
    expect(actsWhileDown({ when: [{ on: 'attack.hit' }] })).toBe(false)
    expect(actsWhileDown({})).toBe(false)
  })
})
