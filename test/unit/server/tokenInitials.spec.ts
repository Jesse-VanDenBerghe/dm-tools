import { describe, it, expect } from 'vitest'
import { tokenInitials } from '~/utils/tokenInitials'

describe('tokenInitials', () => {
  it('uses word initials and the duplicate number', () => {
    expect(tokenInitials('Hollow Drake 2')).toBe('HD2')
    expect(tokenInitials('Hollow Drake')).toBe('HD')
    expect(tokenInitials('Goblin 3')).toBe('GO3')
    expect(tokenInitials('aria')).toBe('AR')
    expect(tokenInitials('Howe-Dead 1')).toBe('HD1')
    expect(tokenInitials('')).toBe('')
  })
})
