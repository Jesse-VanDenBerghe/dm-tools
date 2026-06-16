import { describe, it, expect } from 'vitest'
import { extractWikiLinks, resolveWikiLink, isWikiLink } from '~/server/utils/wikilinks'

describe('isWikiLink', () => {
  it('detects wiki-link strings', () => {
    expect(isWikiLink('[[Goblin King]]')).toBe(true)
    expect(isWikiLink('Goblin King')).toBe(false)
    expect(isWikiLink('[[]]')).toBe(false)
  })
})

describe('extractWikiLinks', () => {
  it('extracts wiki-links from markdown body', () => {
    const body = 'Met [[Goblin King]] at [[Thornfield Village]]. He mentioned [[Sword of Dawn]].'
    const links = extractWikiLinks(body)
    expect(links).toEqual(['Goblin King', 'Thornfield Village', 'Sword of Dawn'])
  })

  it('returns empty array when no links', () => {
    expect(extractWikiLinks('No links here.')).toEqual([])
  })

  it('extracts wiki-links from frontmatter values', () => {
    const data = {
      location: '[[Thornfield Village]]',
      allies: ['[[Iron Guild]]', '[[Merchants]]'],
      name: 'Plain string',
    }
    const links = extractWikiLinks(data)
    expect(links).toContain('Thornfield Village')
    expect(links).toContain('Iron Guild')
    expect(links).toContain('Merchants')
    expect(links).not.toContain('Plain string')
  })
})

describe('resolveWikiLink', () => {
  it('strips brackets from wiki-link', () => {
    expect(resolveWikiLink('[[Goblin King]]')).toBe('Goblin King')
  })

  it('returns plain strings as-is', () => {
    expect(resolveWikiLink('Goblin King')).toBe('Goblin King')
  })
})
