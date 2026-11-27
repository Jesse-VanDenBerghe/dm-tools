import { describe, it, expect } from 'vitest'
import { ENTITY_TYPES, DEFAULT_ENTITY_PATHS } from '~/server/utils/entityTypes'

describe('entityTypes', () => {
  it('includes pc type mapped to world/characters', () => {
    expect(ENTITY_TYPES).toContain('pc')
    expect(DEFAULT_ENTITY_PATHS.pc).toBe('world/characters')
  })

  it('reads GM notes from gm-notes, outside world/', () => {
    expect(DEFAULT_ENTITY_PATHS.gmnote).toBe('gm-notes')
  })
})
