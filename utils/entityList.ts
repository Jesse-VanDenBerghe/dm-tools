export type ListPill = 'all' | 'fight' | 'noart'

/** Filter pills on the list pages: 'fight' = has a combatRole, 'noart' = no image. */
export function applyPill<T extends { data: Record<string, unknown> }>(items: T[], pill: ListPill, hasArt: (e: T) => boolean): T[] {
  if (pill === 'fight') return items.filter(e => e.data.combatRole)
  if (pill === 'noart') return items.filter(e => !hasArt(e))
  return items
}

/** Sections sorted by location (case-insensitive); entries without one go last under "No location". Order inside a section is kept. */
export function groupByLocation<T>(items: T[], location: (e: T) => string): Array<{ label: string; items: T[] }> {
  const map = new Map<string, T[]>()
  const none: T[] = []
  for (const e of items) {
    const loc = location(e).trim()
    if (!loc) { none.push(e); continue }
    map.set(loc, [...(map.get(loc) ?? []), e])
  }
  const sections = [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b, undefined, { sensitivity: 'base' }))
    .map(([label, list]) => ({ label, items: list }))
  if (none.length) sections.push({ label: 'No location', items: none })
  return sections
}
