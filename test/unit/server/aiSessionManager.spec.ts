import { describe, it, expect } from 'vitest'
import { formatPartyRoster } from '~/server/utils/aiSessionManager'

describe('formatPartyRoster', () => {
  it('returns empty string for empty party', () => {
    expect(formatPartyRoster([])).toBe('')
  })

  it('formats a full party member', () => {
    const result = formatPartyRoster([{
      name: 'Aria Sunforge',
      player: 'Jesse',
      class: 'Fighter',
      level: 5,
      max_hp: 45,
      notes: 'Has the Sunstone',
    }])
    expect(result).toContain('## Party')
    expect(result).toContain('Aria Sunforge, Fighter, Level 5, 45 HP')
    expect(result).toContain('[Player: Jesse]')
    expect(result).toContain('Has the Sunstone')
  })

  it('omits missing optional fields', () => {
    const result = formatPartyRoster([{ name: 'Brom' }])
    expect(result).toContain('- Brom')
    expect(result).not.toContain('[Player:')
    expect(result).not.toContain('undefined')
    expect(result).not.toContain('null')
  })

  it('formats multiple party members', () => {
    const result = formatPartyRoster([
      { name: 'Aria', class: 'Fighter' },
      { name: 'Brom', class: 'Rogue' },
    ])
    expect(result).toContain('- Aria, Fighter')
    expect(result).toContain('- Brom, Rogue')
  })
})
