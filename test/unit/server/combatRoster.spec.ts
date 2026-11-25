import { describe, it, expect, beforeEach } from 'vitest'
import { createDatabase, type Database } from '~/server/utils/db'
import { addReferenceCombatant, syncSessionPcCombatants } from '~/server/utils/combatRoster'
import type { VaultService } from '~/server/utils/vault'

describe('combatant source_slug', () => {
  let db: Database
  let sessionId: number

  beforeEach(() => {
    db = createDatabase(':memory:')
    sessionId = db.createSession().id
    db.ensureCombatState(sessionId)
    db.startCombat(sessionId)
  })

  it('links reference-added adversaries to their entity and leaves hand-added ones null', () => {
    const base = { referenceType: 'adversary' as const, maxHp: 5, maxStress: 2, armorSlots: 0, evasion: 10, thresholdMajor: 3, thresholdSevere: 6 }
    const linked = db.createSessionReference(sessionId, { ...base, label: 'Whelp', sourceEntitySlug: 'heath-whelp' })
    const unlinked = db.createSessionReference(sessionId, { ...base, label: 'Ad hoc' })
    expect(addReferenceCombatant(db, sessionId, linked.id).sourceSlug).toBe('heath-whelp')
    expect(addReferenceCombatant(db, sessionId, unlinked.id).sourceSlug).toBeNull()
    expect(db.addCombatant(sessionId, { name: 'Goblin', maxHp: 3, currentHp: 3, isPlayer: false }).sourceSlug).toBeNull()
  })

  it('links PC combatants to the PC slug', async () => {
    const vault = { listEntities: async () => [{ slug: 'mira', data: { name: 'Mira', max_hp: 6 } }] } as unknown as VaultService
    await syncSessionPcCombatants(db, vault, sessionId)
    expect(db.getCombatants(sessionId)[0]).toMatchObject({ pcSlug: 'mira', sourceSlug: 'mira' })
  })
})
