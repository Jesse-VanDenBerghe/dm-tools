import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { createDatabase, type Database } from '~/server/utils/db'
import { tableTokens, tableMap, parsePositionBody } from '~/server/utils/tableTokens'
import { combatantLabel } from '~/utils/combatLabel'

describe('combatantLabel', () => {
  const all = [{ id: 1, name: 'Goblin' }, { id: 2, name: 'Goblin' }, { id: 3, name: 'Mira' }]
  it('numbers duplicates in list order and leaves unique names alone', () => {
    expect(all.map(c => combatantLabel(c, all))).toEqual(['Goblin 1', 'Goblin 2', 'Mira'])
  })
})

describe('table map', () => {
  let db: Database
  let sessionId: number
  const add = (name: string, isPlayer = false, currentHp = 10) =>
    db.addCombatant(sessionId, { name, maxHp: 10, currentHp, maxStress: 3, currentStress: 2, isPlayer })

  beforeEach(() => {
    db = createDatabase(':memory:')
    sessionId = db.createSession({ vaultSessionSlug: 's1', phase: 'run' }).id
  })
  afterEach(() => db.close())

  it('tableTokens: placed only, numbered labels, side, down, no stats', () => {
    const g1 = add('Goblin')
    const g2 = add('Goblin', false, 0)
    const pc = add('Mira', true)
    add('Unplaced')
    db.setCombatantPosition(g1.id, 0.1, 0.2)
    db.setCombatantPosition(g2.id, 0.3, 0.4)
    db.setCombatantPosition(pc.id, 0.5, 0.6)
    const tokens = tableTokens(db.getCombatants(sessionId))
    expect(tokens).toHaveLength(3)
    expect(tokens).toEqual(expect.arrayContaining([
      { id: g1.id, label: 'Goblin 1', side: 'adversary', x: 0.1, y: 0.2, down: false },
      { id: g2.id, label: 'Goblin 2', side: 'adversary', x: 0.3, y: 0.4, down: true },
      { id: pc.id, label: 'Mira', side: 'pc', x: 0.5, y: 0.6, down: false },
    ]))
  })

  it('tableMap: null without combat, scene or combat image; set when all present', () => {
    const c = add('Goblin')
    expect(tableMap(db, sessionId)).toBeNull() // no combat, no scene

    db.setActiveSceneSlug(sessionId, 'tavern')
    db.setTableImage('scene_combat', 'tavern', 'map.png')
    expect(tableMap(db, sessionId)).toBeNull() // combat not active

    db.startCombat(sessionId)
    db.setCombatantPosition(c.id, 0.5, 0.5) // startCombat clears positions
    expect(tableMap(db, sessionId)).toEqual({
      image: '/api/table/images/map.png',
      tokens: [expect.objectContaining({ id: c.id, label: 'Goblin' })],
    })

    db.setActiveSceneSlug(sessionId, 'cellar')
    expect(tableMap(db, sessionId)).toBeNull() // scene has no combat image

    db.setActiveSceneSlug(sessionId, null)
    expect(tableMap(db, sessionId)).toBeNull() // no active scene
  })
})

describe('parsePositionBody', () => {
  it('accepts two finite numbers or two nulls', () => {
    expect(parsePositionBody({ x: 0.2, y: 1.5 })).toEqual({ ok: true, x: 0.2, y: 1.5 })
    expect(parsePositionBody({ x: null, y: null })).toEqual({ ok: true, x: null, y: null })
  })
  it.each([
    [{ x: 0.2, y: null }], [{ x: '0.2', y: 0.1 }], [{ x: NaN, y: 0 }], [{ x: Infinity, y: 0 }], [{ x: 0.5 }], [{}], [null], [undefined],
  ])('rejects %j', (body) => {
    expect(parsePositionBody(body).ok).toBe(false)
  })
})
