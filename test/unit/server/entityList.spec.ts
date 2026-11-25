import { describe, expect, it } from 'vitest'
import { applyPill, distinctStatuses, groupByLocation, tagCounts } from '~/utils/entityList'

const e = (name: string, data: Record<string, unknown> = {}) => ({ name, data })

describe('entityList', () => {
  it('filters by pill', () => {
    const items = [e('a', { combatRole: 'minion' }), e('b'), e('c')]
    expect(applyPill(items, 'all', () => true)).toHaveLength(3)
    expect(applyPill(items, 'fight', () => true).map(i => i.name)).toEqual(['a'])
    expect(applyPill(items, 'noart', i => i.name === 'a').map(i => i.name)).toEqual(['b', 'c'])
  })

  it('groups by location alphabetically, no location last, keeping order inside', () => {
    const loc: Record<string, string> = { a: 'Waterdeep', b: '', c: 'baldur', d: 'Waterdeep', e: ' ' }
    const groups = groupByLocation(['a', 'b', 'c', 'd', 'e'], n => loc[n]!)
    expect(groups.map(g => g.label)).toEqual(['baldur', 'Waterdeep', 'No location'])
    expect(groups[1]!.items).toEqual(['a', 'd'])
    expect(groups[2]!.items).toEqual(['b', 'e'])
  })
})

describe('entityList tags and statuses', () => {
  it('counts tags sorted and lists distinct statuses', () => {
    const items = [
      { data: { tags: ['b', 'a'], status: 'alive' } },
      { data: { tags: ['b', 'b'], status: 'dead' } },
      { data: { status: 'alive' } },
    ]
    expect(tagCounts(items)).toEqual([{ tag: 'a', count: 1 }, { tag: 'b', count: 2 }])
    expect(distinctStatuses(items)).toEqual(['alive', 'dead'])
  })
})
