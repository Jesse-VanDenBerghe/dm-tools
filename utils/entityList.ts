export type ListPill = 'all' | 'fight' | 'noart'

/** Filter pills on the list pages: 'fight' = has a combatRole, 'noart' = no image. */
export function applyPill<T extends { data: Record<string, unknown> }>(items: T[], pill: ListPill, hasArt: (e: T) => boolean): T[] {
  if (pill === 'fight') return items.filter(e => e.data.combatRole)
  if (pill === 'noart') return items.filter(e => !hasArt(e))
  return items
}

/** Sections sorted by location (case-insensitive); entries without one go last under "No location". Order inside a section is kept. */
export function groupByLocation<T>(items: T[], location: (e: T) => string, noneLabel = 'No location'): Array<{ label: string; items: T[] }> {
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
  if (none.length) sections.push({ label: noneLabel, items: none })
  return sections
}

/** Tags used by the entries with how many entries use each, sorted by name. */
export function tagCounts(items: Array<{ data: Record<string, unknown> }>): Array<{ tag: string; count: number }> {
  const counts = new Map<string, number>()
  for (const e of items) {
    for (const t of new Set(Array.isArray(e.data.tags) ? e.data.tags.map(String) : [])) counts.set(t, (counts.get(t) ?? 0) + 1)
  }
  return [...counts].sort(([a], [b]) => a.localeCompare(b)).map(([tag, count]) => ({ tag, count }))
}

/** Distinct `status` values, sorted; the status filter only makes sense with at least two. */
export function distinctStatuses(items: Array<{ data: Record<string, unknown> }>): string[] {
  return [...new Set(items.map(e => e.data.status).filter(Boolean).map(String))].sort()
}
