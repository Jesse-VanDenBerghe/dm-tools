import { describe, expect, it } from 'vitest'
import { detailFacts, entityFacts, entitySubtitle, primaryRelation } from '~/utils/entityFacts'

describe('entitySubtitle', () => {
  it('joins the subtitle fields and drops values equal to the type', () => {
    expect(entitySubtitle('npc', { role: 'smith', race: 'dwarf' })).toBe('smith · dwarf')
    expect(entitySubtitle('location', { type: 'location', region: 'North' })).toBe('North')
    expect(entitySubtitle('scene', { sceneType: 'combat' })).toBe('Combat')
  })
})

describe('entityFacts', () => {
  it('lists the type fields in order, unwrapping wikilinks and joining arrays', () => {
    expect(entityFacts('faction', { status: 'active', allies: ['[[Guild]]', '[[Crown|The Crown]]'], enemies: '' })).toEqual([
      { label: 'Status', value: 'active' },
      { label: 'Allies', value: 'Guild, The Crown' },
    ])
  })
  it('keeps zero values and drops ones that repeat the type', () => {
    expect(entityFacts('adversary', { tier: 0, role: 'adversary', difficulty: 12 })).toEqual([
      { label: 'Tier', value: '0' }, { label: 'Difficulty', value: '12' },
    ])
  })
  it('returns nothing for an unknown type', () => {
    expect(entityFacts('mystery', { a: 1 })).toEqual([])
  })
})

describe('primaryRelation', () => {
  it('prefers an NPC faction over its location', () => {
    expect(primaryRelation('npc', { faction: '[[Guild]]', location: 'Town' })).toBe('Guild')
    expect(primaryRelation('npc', { location: '[[Town]]' })).toBe('Town')
    expect(primaryRelation('item', { location: 'x' })).toBe('')
  })
})

describe('detailFacts', () => {
  it('lists the leftover fields, skipping shown, empty and structured ones', () => {
    expect(detailFacts('npc', {
      name: 'A', slug: 'a', tags: ['x'], location: 'Town', hairColour: 'red', allies: ['[[B]]', 'C'], empty: '', adversaries: [{ slug: 'z' }], hp: 5,
    }, ['hp'])).toEqual([
      { label: 'Hair Colour', value: 'red' },
      { label: 'Allies', value: 'B, C' },
    ])
  })
})
