import { describe, expect, it, vi } from 'vitest'
import {
  buildEntityContextBundle,
  buildMultiEntityContext,
  extractMentionSnippet,
  extractWikilinksFromEntity,
  formatEntityContextForPrompt,
  summarizeEntity,
  type EntityRow,
} from '~/server/utils/entityContext'
import type { VaultService } from '~/server/utils/vault'

function makeVault(entities: EntityRow[]): VaultService {
  return {
    listEntities: vi.fn(async (type: string) =>
      entities
        .filter(e => e.entityType === type)
        .map(e => ({ slug: e.slug, data: e.data, body: e.body })),
    ),
    readEntity: vi.fn(async (type: string, slug: string) => {
      const found = entities.find(e => e.entityType === type && e.slug === slug)
      if (!found) throw new Error(`Entity not found: ${type}/${slug}`)
      return { slug: found.slug, data: found.data, body: found.body }
    }),
  } as unknown as VaultService
}

describe('entityContext', () => {
  it('summarizes entities with stripped headings, truncated text, and inferred kind', () => {
    const summary = summarizeEntity({
      entityType: 'npc',
      slug: 'pink-the-pony',
      data: { name: 'Pink', role: 'Mount', status: 'alive', tags: ['party', 'pony'] },
      body: `# Heading\n\n${'A loyal pony. '.repeat(25)}`,
    })
    expect(summary).toEqual({
      entityType: 'npc',
      slug: 'pink-the-pony',
      name: 'Pink',
      kind: 'Mount',
      status: 'alive',
      tags: ['party', 'pony'],
      summary: expect.stringMatching(/^A loyal pony\..*…$/),
    })
    expect(summary.summary!.length).toBeLessThanOrEqual(161)
  })

  it('extracts deduplicated wikilinks from body and frontmatter strings/arrays', () => {
    const links = extractWikilinksFromEntity({
      data: {
        location: '[[Ásdís Hot Spring]]',
        allies: ['[[Marlowe Fairwind|Marlowe]]', '[[Barnacle]]'],
      },
      body: 'Saved by [[Marlowe Fairwind]] near [[Ásdís Hot Spring]] after [[Dead Man\'s Bend]].',
    })
    expect(links).toEqual(['Marlowe Fairwind', 'Ásdís Hot Spring', 'Dead Man\'s Bend', 'Barnacle'])
  })

  it('extracts a clean word-bounded mention snippet', () => {
    const text = `${'Before text words '.repeat(12)}She carried [[Pink]] safely back to camp.${' After text words'.repeat(12)}`
    const snippet = extractMentionSnippet(text, ['[[Pink]]', 'Pink'], 80)
    expect(snippet).toBeDefined()
    expect(snippet).toContain('[[Pink]]')
    expect(snippet!.startsWith('…')).toBe(true)
    expect(snippet!.endsWith('…')).toBe(true)
  })

  it('builds 1-hop linked and backlink context, deduping bidirectional links and honoring caps', async () => {
    const entities: EntityRow[] = [
      {
        entityType: 'npc',
        slug: 'pink-the-pony',
        data: { name: 'Pink', role: 'Mount', location: '[[Hot Spring]]' },
        body: 'Rescued by [[Marlowe Fairwind|Marlowe]] near [[Pink]] herself.',
      },
      {
        entityType: 'location',
        slug: 'hot-spring',
        data: { name: 'Hot Spring', locationType: 'camp' },
        body: 'Warm mineral pools.',
      },
      {
        entityType: 'pc',
        slug: 'marlowe-fairwind',
        data: { name: 'Marlowe Fairwind', class: 'Sorcerer' },
        body: 'Marlowe cared for [[Pink]] after the ambush.',
      },
      {
        entityType: 'scene',
        slug: 'act-one',
        data: {
          name: 'Act One',
          sceneType: 'encounter',
          adversaries: [{ slug: 'pink-the-pony', type: 'npc' }],
        },
        body: 'The party travels along the canyon.',
      },
      {
        entityType: 'npc',
        slug: 'asdis',
        data: { name: 'Ásdís', location: 'Hot Spring' },
        body: 'She offered hay for [[pink-the-pony]].',
      },
      {
        entityType: 'gmnote',
        slug: 'extra-1',
        data: { name: 'Extra 1' },
        body: 'Saw [[Pink]] yesterday.',
      },
    ]

    const vault = makeVault(entities)
    const bundle = await buildEntityContextBundle(vault, 'npc', 'pink-the-pony', { maxBacklinks: 2 })

    // Forward links resolve aliased body + frontmatter wikilinks and skip self
    expect(bundle.linked.map(l => `${l.entityType}/${l.slug}`)).toEqual([
      'pc/marlowe-fairwind',
      'location/hot-spring',
    ])

    // Bidirectional marlowe-fairwind is NOT duplicated in backlinks; wikilink slug match + scene structured ref are included, capped at 2
    expect(bundle.backlinks.map(b => `${b.entityType}/${b.slug}`)).toEqual([
      'npc/asdis',
      'scene/act-one',
    ])
    expect(bundle.backlinks[0]?.snippet).toContain('[[pink-the-pony]]')

    // Plain-text frontmatter location ref match
    const hotSpringBundle = await buildEntityContextBundle(vault, 'location', 'hot-spring')
    expect(hotSpringBundle.backlinks.map(b => `${b.entityType}/${b.slug}`)).toEqual([
      'npc/pink-the-pony',
      'npc/asdis',
    ])
  })

  it('builds structured scene adversary and environment forward links', async () => {
    const entities: EntityRow[] = [
      {
        entityType: 'scene',
        slug: 'ambush',
        data: {
          name: 'Ambush',
          adversaries: [{ slug: 'wolf', type: 'adversary' }, { slug: 'guide', type: 'npc' }],
          environments: ['pass'],
        },
        body: 'An icy pass.',
      },
      { entityType: 'adversary', slug: 'wolf', data: { name: 'Frost Wolf', role: 'skulk' }, body: 'Bites hard.' },
      { entityType: 'npc', slug: 'guide', data: { name: 'Halvor', role: 'guide' }, body: 'Knows the trail.' },
      { entityType: 'environment', slug: 'pass', data: { name: 'High Pass', environmentType: 'exploration' }, body: 'Windy.' },
    ]
    const bundle = await buildEntityContextBundle(makeVault(entities), 'scene', 'ambush')
    expect(bundle.linked.map(l => `${l.entityType}/${l.slug}`)).toEqual([
      'adversary/wolf',
      'npc/guide',
      'environment/pass',
    ])
  })

  it('dedupes multi-entity targets preferring mentioned over viewing and skips missing targets', async () => {
    const entities: EntityRow[] = [
      { entityType: 'npc', slug: 'pink', data: { name: 'Pink' }, body: 'Pony.' },
      { entityType: 'location', slug: 'camp', data: { name: 'Camp' }, body: 'Camp.' },
    ]
    const vault = makeVault(entities)
    const bundles = await buildMultiEntityContext(vault, [
      { entityType: 'npc', slug: 'pink', source: 'viewing' },
      { entityType: 'npc', slug: 'missing-npc', source: 'mentioned' },
      { entityType: 'npc', slug: 'pink', source: 'mentioned' },
      { entityType: 'location', slug: 'camp', source: 'mentioned' },
    ])
    expect(bundles).toHaveLength(2)
    expect(bundles[0]!.entity.slug).toBe('pink')
    expect(bundles[0]!.source).toBe('mentioned')
    expect(bundles[1]!.entity.slug).toBe('camp')
  })

  it('formats <quill-context> blocks and enforces body/total character budgets', () => {
    const empty = formatEntityContextForPrompt([])
    expect(empty).toBe('')

    const formatted = formatEntityContextForPrompt([
      {
        source: 'mentioned',
        entity: { entityType: 'npc', slug: 'pink', data: { name: 'Pink', role: 'Mount' }, body: 'A'.repeat(200) },
        linked: [{ entityType: 'location', slug: 'camp', name: 'Camp', kind: 'hub', summary: 'Safe camp.' }],
        backlinks: [{ entityType: 'scene', slug: 's1', name: 'Scene 1', snippet: 'Pink waits outside.' }],
      },
      {
        source: 'viewing',
        entity: { entityType: 'location', slug: 'camp', data: { name: 'Camp' }, body: 'B'.repeat(500) },
        linked: [],
        backlinks: [],
      },
    ], { maxBodyChars: 50, maxTotalChars: 480 })

    expect(formatted.startsWith('<quill-context>\nPreloaded vault entries')).toBe(true)
    expect(formatted.endsWith('\n</quill-context>')).toBe(true)
    expect(formatted).toContain('### [Mentioned] Pink (npc/pink)')
    expect(formatted).toContain('role: Mount')
    expect(formatted).toContain('…[truncated; call read_entity for full text]')
    expect(formatted).toContain('Linked entries:\n- location/camp — Camp (hub): Safe camp.')
    expect(formatted).toContain('Referenced by (backlinks):\n- scene/s1 — Scene 1: "Pink waits outside."')
    expect(formatted).not.toContain('### [Viewing] Camp')
    expect(formatted.length).toBeLessThanOrEqual(480)
  })
})
