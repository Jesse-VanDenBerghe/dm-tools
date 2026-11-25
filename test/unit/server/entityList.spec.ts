import { describe, expect, it } from 'vitest'
import { applyPill, groupByLocation } from '~/utils/entityList'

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
