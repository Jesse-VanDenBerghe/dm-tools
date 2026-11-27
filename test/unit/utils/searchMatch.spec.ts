import { describe, expect, it } from 'vitest'
import { findMatch, highlightParts, plainText } from '~/utils/searchMatch'

const entity = (data: Record<string, unknown>, body = '') => ({ slug: 'kari', data, body })

describe('findMatch', () => {
  it('prefers the name, then tags, then fields, then the body', () => {
    expect(findMatch(entity({ name: 'Kári' }, 'Kári tends fires'), 'kári')).toEqual({ field: 'name', snippet: 'Kári', rank: 0 })
    expect(findMatch(entity({ name: 'Kári', tags: ['child', 'selvik'] }), 'selv')).toMatchObject({ field: 'tags', snippet: 'child, selvik', rank: 1 })
    expect(findMatch(entity({ name: 'Kári', personality: 'curious, fearless' }), 'fearless')).toMatchObject({ field: 'personality', rank: 1 })
    expect(findMatch(entity({ name: 'Kári' }, 'Keeps the [[need-fire|need-fires]] lit.'), 'need-fires')).toMatchObject({ field: 'body', snippet: 'Keeps the need-fires lit.', rank: 2 })
    expect(findMatch(entity({ name: 'Kári' }, 'nothing here'), 'wolf')).toBeNull()
  })

  it('trims long text around the hit on word boundaries', () => {
    const body = `${'lorem ipsum '.repeat(20)}the white wolf watched ${'dolor sit '.repeat(20)}`
    const { snippet } = findMatch(entity({ name: 'X' }, body), 'white wolf')!
    expect(snippet.startsWith('… ')).toBe(true)
    expect(snippet.endsWith(' …')).toBe(true)
    expect(snippet).toContain('the white wolf watched')
    const words = new Set(body.split(' '))
    expect(snippet.replace(/^… | …$/g, '').split(' ').every(w => words.has(w))).toBe(true)
  })
})

describe('highlightParts', () => {
  it('marks every case-insensitive hit', () => {
    expect(highlightParts('Wolf and wolf', 'wolf')).toEqual([
      { text: 'Wolf', hit: true }, { text: ' and ', hit: false }, { text: 'wolf', hit: true },
    ])
  })
})

describe('plainText', () => {
  it('turns wikilinks into labels and drops markdown marks', () => {
    expect(plainText('## Hook\n**Bold** [[kari]] and [[selvik|Selvík]]')).toBe('Hook Bold kari and Selvík')
  })
})
