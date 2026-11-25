import { describe, expect, it } from 'vitest'
import { ART_OWNER_BY_TYPE, ART_OWNER_TYPES, artOwnerType, entityTypeForArtOwner } from '~/utils/artOwner'

describe('art owner mapping', () => {
  it('keeps the original three owner names', () => {
    expect(artOwnerType('adversary')).toBe('adversary_token')
    expect(artOwnerType('pc')).toBe('pc_token')
    expect(artOwnerType('npc')).toBe('npc_token')
  })
  it('maps every entity type with art and back', () => {
    for (const [type, owner] of Object.entries(ART_OWNER_BY_TYPE)) {
      expect(artOwnerType(type)).toBe(owner)
      expect(entityTypeForArtOwner(owner)).toBe(type)
    }
    expect(ART_OWNER_TYPES).toHaveLength(8)
    expect(ART_OWNER_TYPES).toEqual(expect.arrayContaining(['location_token', 'faction_token', 'item_token', 'lore_token', 'environment_token']))
  })
  it.each(['scene', 'session', '', 'toString', undefined, 3])('rejects %j', (v) => {
    expect(artOwnerType(v)).toBeNull()
    expect(entityTypeForArtOwner(v)).toBeNull()
  })
})
