export interface Fact { label: string; value: string }

export function stripWikilinks(text: string): string {
  return text.replace(/\[\[([^\]|]+\|)?([^\]]+)\]\]/g, '$2')
}

// [label, frontmatter key] per type, in display order
const FACTS: Record<string, Array<[string, string]>> = {
  npc: [['Location', 'location'], ['Disposition', 'disposition'], ['Race', 'race']],
  location: [['Parent', 'parent'], ['Type', 'type'], ['Region', 'region']],
  faction: [['Status', 'status'], ['Allies', 'allies'], ['Enemies', 'enemies']],
  item: [['Rarity', 'rarity'], ['Type', 'type'], ['Owner', 'owner']],
  lore: [['Category', 'category']],
  environment: [['Tier', 'tier'], ['Difficulty', 'difficulty'], ['Type', 'environmentType']],
  adversary: [['Tier', 'tier'], ['Role', 'role'], ['Difficulty', 'difficulty']],
  pc: [['Class', 'class'], ['Subclass', 'subclass'], ['Ancestry', 'ancestry'], ['Community', 'community'], ['Level', 'level']],
  scene: [['Status', 'status']],
}

/** The labelled facts the detail rail shows for an entity; empty values and values that just repeat the type are dropped. */
export function entityFacts(type: string, data: Record<string, unknown>): Fact[] {
  return (FACTS[type] ?? []).flatMap(([label, key]) => {
    const raw = data[key]
    const value = stripWikilinks(Array.isArray(raw) ? raw.join(', ') : String(raw ?? '')).trim()
    return value && value.toLowerCase() !== type ? [{ label, value }] : []
  })
}

const HIDDEN = new Set(['name', 'slug', 'type', 'tags', 'status', 'image', 'combatRole'])
const humanise = (key: string) => key.replace(/([A-Z])/g, ' $1').replace(/[_-]+/g, ' ').trim().replace(/^./, c => c.toUpperCase())

/** Frontmatter the rail's type facts and the banner don't show, as labelled values; `skip` = other keys shown elsewhere (stat fields, subtitle). */
export function detailFacts(type: string, data: Record<string, unknown>, skip: Iterable<string> = []): Fact[] {
  const shown = new Set([...HIDDEN, ...skip, ...(FACTS[type] ?? []).map(([, key]) => key)])
  return Object.entries(data).flatMap(([key, raw]) => {
    if (shown.has(key) || raw == null || (typeof raw === 'object' && !Array.isArray(raw)) || (Array.isArray(raw) && raw.some(v => typeof v === 'object'))) return []
    const value = stripWikilinks(Array.isArray(raw) ? raw.join(', ') : String(raw)).trim()
    return value ? [{ label: humanise(key), value }] : []
  })
}

export const TYPE_LABELS: Record<string, string> = {
  npc: 'NPC', location: 'Location', faction: 'Faction', item: 'Item', lore: 'Lore',
  scene: 'Scene', pc: 'PC', adversary: 'Adversary', environment: 'Environment', gmnote: 'GM note',
}

export const SUBTITLE_FIELDS: Record<string, string[]> = {
  npc: ['role', 'race'],
  location: ['type', 'region'],
  faction: ['factionType'],
  item: ['type', 'rarity'],
  lore: ['category'],
  scene: ['sceneType'],
  pc: ['player', 'class', 'subclass'],
  adversary: ['role'],
  environment: ['environmentType'],
}

/** The banner subtitle: the type's subtitle fields joined with " · ", values that just repeat the type dropped. */
export function entitySubtitle(type: string, data: Record<string, unknown>): string {
  return (SUBTITLE_FIELDS[type] ?? []).map(f => data[f]).filter(Boolean).map(String)
    .filter(v => v.trim().toLowerCase() !== type)
    .map(v => type === 'scene' ? v.charAt(0).toUpperCase() + v.slice(1) : v)
    .join(' · ')
}

/** What the banner eyebrow adds after the type: an NPC's faction or location, a location's parent. */
export function primaryRelation(type: string, data: Record<string, unknown>): string {
  const key = type === 'npc' ? (data.faction ? 'faction' : 'location') : type === 'location' ? 'parent' : ''
  const value = key && data[key] ? stripWikilinks(String(data[key])) : ''
  return value.toLowerCase() === type ? '' : value
}
