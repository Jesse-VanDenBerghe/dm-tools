import { describe, it, expect } from 'vitest'
import { parseFrontmatter, serializeFrontmatter } from '~/server/utils/frontmatter'

describe('parseFrontmatter', () => {
  it('parses frontmatter and body from markdown', () => {
    const content = `---
type: npc
name: Goblin King
tags:
  - villain
  - boss
status: alive
---

# Goblin King

The self-proclaimed ruler.`

    const result = parseFrontmatter(content)
    expect(result.data.type).toBe('npc')
    expect(result.data.name).toBe('Goblin King')
    expect(result.data.tags).toEqual(['villain', 'boss'])
    expect(result.data.status).toBe('alive')
    expect(result.body).toContain('# Goblin King')
    expect(result.body).toContain('The self-proclaimed ruler.')
  })

  it('returns empty data for files without frontmatter', () => {
    const content = '# Just a heading\n\nSome text.'
    const result = parseFrontmatter(content)
    expect(result.data).toEqual({})
    expect(result.body).toContain('# Just a heading')
  })

  it('preserves unknown fields', () => {
    const content = `---
type: npc
name: Test
custom_field: custom_value
nested:
  key: value
---

Body.`

    const result = parseFrontmatter(content)
    expect(result.data.custom_field).toBe('custom_value')
    expect(result.data.nested).toEqual({ key: 'value' })
  })
})

describe('serializeFrontmatter', () => {
  it('combines data and body into markdown with frontmatter', () => {
    const data = { type: 'npc', name: 'Goblin King', tags: ['villain'] }
    const body = '# Goblin King\n\nDescription.'
    const result = serializeFrontmatter(data, body)
    expect(result).toContain('---')
    expect(result).toContain('type: npc')
    expect(result).toContain('name: Goblin King')
    expect(result).toContain('# Goblin King')
  })

  it('handles empty body', () => {
    const data = { type: 'location', name: 'Tavern' }
    const result = serializeFrontmatter(data, '')
    expect(result).toContain('type: location')
    expect(result).toContain('name: Tavern')
  })

  it('round-trips without data loss', () => {
    const original = `---
type: npc
name: Test
tags:
  - a
  - b
custom: value
---

Body text here.`

    const parsed = parseFrontmatter(original)
    const serialized = serializeFrontmatter(parsed.data, parsed.body)
    const reparsed = parseFrontmatter(serialized)

    expect(reparsed.data).toEqual(parsed.data)
    expect(reparsed.body.trim()).toBe(parsed.body.trim())
  })
})
