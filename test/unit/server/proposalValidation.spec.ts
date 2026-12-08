import { describe, expect, it } from 'vitest'
import { validateProposalChanges } from '~/server/utils/proposalValidation'

describe('validateProposalChanges', () => {
  it('rejects non-array payloads', () => {
    expect(() => validateProposalChanges(null)).toThrow('changes must be a list')
    expect(() => validateProposalChanges('body')).toThrow('changes must be a list')
    expect(() => validateProposalChanges({})).toThrow('changes must be a list')
  })

  it('rejects empty changes when no image is attached', () => {
    expect(() => validateProposalChanges([], false)).toThrow('at least one change')
    expect(() => validateProposalChanges([])).toThrow('at least one change')
  })

  it('rejects malformed change items', () => {
    expect(() => validateProposalChanges([null])).toThrow('non-empty field name')
    expect(() => validateProposalChanges([{ field: '   ', old: null, new: 'x' }])).toThrow('non-empty field name')
    expect(() => validateProposalChanges([{ field: 'body', old: 'a' }])).toThrow('new value')
  })

  it('rejects pure no-op proposals where every field matches its current value', () => {
    expect(() => validateProposalChanges([
      { field: 'body', old: 'Same text', new: 'Same text' },
      { field: 'tags', old: ['a', 'b'], new: ['a', 'b'] },
    ])).toThrow('no actual changes')
    expect(() => validateProposalChanges([
      { field: 'notes', old: null, new: null },
    ])).toThrow('no actual changes')
  })

  it('accepts empty changes when attachImage is provided', () => {
    expect(validateProposalChanges([], true)).toEqual([])
  })

  it('accepts valid changes including new fields and mixed unchanged/changed lists', () => {
    const valid = [
      { field: 'name', old: null, new: 'Captain Hale' },
      { field: 'status', old: 'alive', new: 'alive' },
      { field: 'body', old: 'Old', new: 'Updated' },
    ]
    expect(validateProposalChanges(valid)).toEqual(valid)
  })
})
