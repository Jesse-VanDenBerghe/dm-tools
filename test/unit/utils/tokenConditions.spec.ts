import { describe, expect, it } from 'vitest'
import { tokenConditions } from '~/utils/tokenConditions'

describe('tokenConditions', () => {
  it('fades Hidden and badges the rest, case-insensitively', () => {
    expect(tokenConditions(' hidden, Vulnerable ,Burning,')).toEqual({
      hidden: true,
      marks: [{ key: 'vulnerable', label: 'Vulnerable' }, { key: 'other', label: 'Burning' }],
    })
    expect(tokenConditions(['Restrained'])).toEqual({ hidden: false, marks: [{ key: 'restrained', label: 'Restrained' }] })
    expect(tokenConditions('')).toEqual({ hidden: false, marks: [] })
  })
})
