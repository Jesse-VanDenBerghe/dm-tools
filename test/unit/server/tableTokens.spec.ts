import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { createDatabase, type Database } from '~/server/utils/db'
import { tableTokens, tableMap, parsePositionBody, parseCropBody, tokenImage, tokenImages, tableReveal, parseRevealBody, revealLabel } from '~/server/utils/tableTokens'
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
    db.updateCombatant(pc.id, { conditions: 'Hidden, Vulnerable' })
    const tokens = tableTokens(db, db.getCombatants(sessionId))
    expect(tokens).toHaveLength(3)
    expect(tokens).toEqual(expect.arrayContaining([
      { id: g1.id, label: 'Goblin 1', side: 'adversary', x: 0.1, y: 0.2, down: false, image: null, conditions: [] },
      { id: g2.id, label: 'Goblin 2', side: 'adversary', x: 0.3, y: 0.4, down: true, image: null, conditions: [] },
      { id: pc.id, label: 'Mira', side: 'pc', x: 0.5, y: 0.6, down: false, image: null, conditions: ['Hidden', 'Vulnerable'] },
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

  it('stores NPC map tokens, projects placed ones onto tableTokens/tableMap with negative IDs, and clears on startCombat', () => {
    db.setActiveSceneSlug(sessionId, 'tavern')
    db.setTableImage('scene_combat', 'tavern', 'map.png')
    db.startCombat(sessionId)

    const t1 = db.addMapToken(sessionId, { entitySlug: 'innkeeper', label: 'Greta' })
    const t2 = db.addMapToken(sessionId, { entitySlug: 'innkeeper', label: 'Greta' })
    const t3 = db.addMapToken(sessionId, { entitySlug: 'bard', label: 'Pip' })
    db.setTableImage('npc_token', 'innkeeper', 'greta.png')

    expect(db.listMapTokens(sessionId)).toHaveLength(3)
    expect(tableTokens(db, [], db.listMapTokens(sessionId))).toEqual([]) // unplaced omitted

    db.setMapTokenPosition(t1.id, 0.2, 0.8)
    db.setMapTokenPosition(t2.id, 1.5, -0.2) // clamps to [0, 1]
    expect(db.getMapToken(t2.id)).toMatchObject({ mapX: 1, mapY: 0 })

    const projected = tableMap(db, sessionId)
    expect(projected?.tokens).toEqual([
      {
        id: -t1.id,
        label: 'Greta 1',
        side: 'npc',
        x: 0.2,
        y: 0.8,
        down: false,
        image: { url: '/api/table/images/greta.png', crop: null },
        conditions: [],
      },
      {
        id: -t2.id,
        label: 'Greta 2',
        side: 'npc',
        x: 1,
        y: 0,
        down: false,
        image: { url: '/api/table/images/greta.png', crop: null },
        conditions: [],
      },
    ])

    db.setMapTokenPosition(t2.id, null, null)
    expect(db.getMapToken(t2.id)?.mapX).toBeNull()
    expect(tableMap(db, sessionId)?.tokens).toHaveLength(1)

    db.deleteMapToken(t3.id)
    expect(db.listMapTokens(sessionId)).toHaveLength(2)

    db.startCombat(sessionId)
    expect(db.listMapTokens(sessionId)).toEqual([])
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

describe('parseCropBody', () => {
  const ok = { ownerType: 'adversary_token', ownerRef: 'whelp', crop: { x: 0.5, y: 0, zoom: 4, aspect: 1.5 } }
  it('accepts a valid crop, a pc_token, an npc_token and null', () => {
    expect(parseCropBody(ok)).toEqual(ok.crop && { ok: true, ...ok })
    expect(parseCropBody({ ...ok, ownerType: 'pc_token', crop: null })).toEqual({ ok: true, ownerType: 'pc_token', ownerRef: 'whelp', crop: null })
    expect(parseCropBody({ ...ok, ownerType: 'npc_token', crop: null })).toEqual({ ok: true, ownerType: 'npc_token', ownerRef: 'whelp', crop: null })
    for (const t of ['location', 'faction', 'item', 'lore', 'environment']) expect(parseCropBody({ ...ok, ownerType: `${t}_token` }).ok).toBe(true)
  })
  it.each([
    [{ ownerType: 'scene' }], [{ ownerRef: '' }], [{ ownerRef: 5 }], [{ crop: undefined }], [{ crop: { x: 1.1, y: 0, zoom: 1, aspect: 1 } }],
    [{ crop: { x: 0, y: -0.1, zoom: 1, aspect: 1 } }], [{ crop: { x: 0, y: 0, zoom: 0.9, aspect: 1 } }], [{ crop: { x: 0, y: 0, zoom: 4.1, aspect: 1 } }],
    [{ crop: { x: 0, y: 0, zoom: 1, aspect: 0 } }], [{ crop: { x: NaN, y: 0, zoom: 1, aspect: 1 } }], [{ crop: { x: '0', y: 0, zoom: 1, aspect: 1 } }],
  ])('rejects %j', (patch) => {
    expect(parseCropBody({ ...ok, ...patch }).ok).toBe(false)
  })
  it('accepts the inclusive bounds x=1, y=1, zoom=1', () => {
    expect(parseCropBody({ ...ok, crop: { x: 1, y: 1, zoom: 1, aspect: 1 } }).ok).toBe(true)
  })
  it('rejects non-objects', () => {
    expect(parseCropBody(null).ok).toBe(false)
  })
})

describe('tokenImage', () => {
  let db: Database
  let sessionId: number
  const crop = { x: 0.3, y: 0.7, zoom: 2, aspect: 1 }
  beforeEach(() => {
    db = createDatabase(':memory:')
    sessionId = db.createSession({ vaultSessionSlug: 's1', phase: 'run' }).id
  })
  afterEach(() => db.close())
  const add = (input: Record<string, unknown>) => db.addCombatant(sessionId, { name: 'X', maxHp: 5, currentHp: 5, isPlayer: false, ...input })

  it('adversary by sourceSlug, with crop', () => {
    db.setTableImage('adversary_token', 'whelp', 'w.png')
    db.setTableImageCrop('adversary_token', 'whelp', crop)
    const c = add({ sourceSlug: 'whelp' })
    expect(tokenImage(db, c)).toEqual({ url: '/api/table/images/w.png', crop })
    expect(tokenImages(db, [c])).toEqual({ [c.id]: { url: '/api/table/images/w.png', crop } })
  })
  it('PC by sourceSlug and by the pcSlug fallback', () => {
    db.setTableImage('pc_token', 'mira', 'm.png')
    expect(tokenImage(db, add({ isPlayer: true, sourceSlug: 'mira' }))).toEqual({ url: '/api/table/images/m.png', crop: null })
    expect(tokenImage(db, add({ isPlayer: true, pcSlug: 'mira' }))?.url).toBe('/api/table/images/m.png')
  })
  it('null without a slug or an image; never crosses owner types', () => {
    db.setTableImage('pc_token', 'whelp', 'p.png')
    expect(tokenImage(db, add({}))).toBeNull()
    expect(tokenImage(db, add({ sourceSlug: 'whelp' }))).toBeNull()
    const c = add({ isPlayer: true, sourceSlug: 'nobody' })
    expect(tokenImage(db, c)).toBeNull()
    expect(tokenImages(db, [c])).toEqual({})
  })
  it('a TV token with an image has exactly the player-safe keys', () => {
    db.setTableImage('adversary_token', 'whelp', 'w.png')
    const c = add({ sourceSlug: 'whelp' })
    db.setCombatantPosition(c.id, 0.1, 0.1)
    expect(Object.keys(tableTokens(db, db.getCombatants(sessionId))[0]!).sort()).toEqual(['conditions', 'down', 'id', 'image', 'label', 'side', 'x', 'y'])
  })
  it('puts image on the TV token', () => {
    db.setTableImage('adversary_token', 'whelp', 'w.png')
    const c = add({ sourceSlug: 'whelp' })
    db.setCombatantPosition(c.id, 0.1, 0.1)
    expect(tableTokens(db, db.getCombatants(sessionId))[0]?.image).toEqual({ url: '/api/table/images/w.png', crop: null })
  })
})

describe('parseRevealBody', () => {
  it('accepts the three token owner types with a non-empty ref', () => {
    expect(parseRevealBody({ ownerType: 'pc_token', ownerRef: 'mira' })).toEqual({ ok: true, ownerType: 'pc_token', ownerRef: 'mira' })
    expect(parseRevealBody({ ownerType: 'adversary_token', ownerRef: 'x' }).ok).toBe(true)
    expect(parseRevealBody({ ownerType: 'npc_token', ownerRef: 'kolbeinn' }).ok).toBe(true)
    for (const t of ['location', 'faction', 'item', 'lore', 'environment']) expect(parseRevealBody({ ownerType: `${t}_token`, ownerRef: 'x' }).ok).toBe(true)
  })
  it.each([[{ ownerType: 'scene', ownerRef: 'x' }], [{ ownerType: 'pc_token', ownerRef: '' }], [{ ownerType: 'pc_token', ownerRef: 3 }], [{}], [null]])('rejects %j', (body) => {
    expect(parseRevealBody(body).ok).toBe(false)
  })
})

describe('table reveal', () => {
  let db: Database
  let sessionId: number
  beforeEach(() => {
    db = createDatabase(':memory:')
    sessionId = db.createSession({ vaultSessionSlug: 's1', phase: 'run' }).id
  })
  afterEach(() => db.close())

  it('sets, replaces and clears', () => {
    expect(db.getTableReveal(sessionId)).toBeNull()
    db.setTableReveal(sessionId, { ownerType: 'adversary_token', ownerRef: 'a', label: 'A' })
    db.setTableReveal(sessionId, { ownerType: 'pc_token', ownerRef: 'b', label: 'B' })
    expect(db.getTableReveal(sessionId)).toEqual({ ownerType: 'pc_token', ownerRef: 'b', label: 'B' })
    db.clearTableReveal(sessionId)
    expect(db.getTableReveal(sessionId)).toBeNull()
  })
  it('removing an entity\'s art clears its reveal, so new art is not shown unasked', () => {
    db.setTableImage('adversary_token', 'a', 'a.png')
    db.setTableReveal(sessionId, { ownerType: 'adversary_token', ownerRef: 'a', label: 'A' })
    db.clearTableImage('adversary_token', 'a')
    expect(db.getTableReveal(sessionId)).toBeNull()
    db.setTableImage('adversary_token', 'a', 'b.png')
    expect(tableReveal(db, sessionId)).toBeNull()
  })
  it('deleting the session removes its reveal', () => {
    db.setTableReveal(sessionId, { ownerType: 'pc_token', ownerRef: 'b', label: 'B' })
    db.deleteSession(sessionId)
    expect(db.getTableReveal(sessionId)).toBeNull()
  })
  it('state reveal has only url, label and owner, and is null once the art is gone', () => {
    db.setTableImage('adversary_token', 'a', 'a.png')
    db.setTableReveal(sessionId, { ownerType: 'adversary_token', ownerRef: 'a', label: 'Howe-Dead' })
    const reveal = tableReveal(db, sessionId)
    expect(reveal).toEqual({ url: '/api/table/images/a.png', label: 'Howe-Dead', ownerType: 'adversary_token', ownerRef: 'a' })
    expect(Object.keys(reveal!).sort()).toEqual(['label', 'ownerRef', 'ownerType', 'url'])
    db.clearTableImage('adversary_token', 'a')
    expect(tableReveal(db, sessionId)).toBeNull()
  })
})

describe('revealLabel', () => {
  it('uses the entity name, else the slug', () => {
    expect(revealLabel({ data: { name: 'Howe-Dead' } }, 'howe-dead')).toBe('Howe-Dead')
    expect(revealLabel({ data: { name: '' } }, 'howe-dead')).toBe('howe-dead')
    expect(revealLabel({ data: {} }, 'howe-dead')).toBe('howe-dead')
    expect(revealLabel(null, 'howe-dead')).toBe('howe-dead')
  })
})

describe('token images endpoint', () => {
  it('serves scene images like token art, and still rejects other owner types', async () => {
    const { vi } = await import('vitest')
    const { createError } = await import('h3')
    const db = createDatabase(':memory:')
    db.setTableImage('scene', 'the-howe', 'howe.png')
    db.setTableImage('scene', 'the-bend', 'bend-1.png')
    const picked = db.addSceneImage('the-bend', 'bend-2.png')
    db.setShownSceneImage('the-bend', picked)
    db.setTableImage('adversary_token', 'wolf', 'wolf.png')
    let ownerType = 'scene'
    vi.stubGlobal('defineEventHandler', (h: unknown) => h)
    vi.stubGlobal('createError', createError)
    vi.stubGlobal('getQuery', () => ({ ownerType }))
    const handler = (await import('~/server/api/table/images/tokens.get')).default as (e: unknown) => unknown
    const event = { context: { db } }
    expect(handler(event)).toEqual({
      'the-howe': { url: '/api/table/images/howe.png', crop: null },
      'the-bend': { url: '/api/table/images/bend-2.png', crop: null }, // the picked one, not the first
    })
    ownerType = 'session'
    expect(() => handler(event)).toThrow()
    vi.unstubAllGlobals()
    db.close()
  })
})
