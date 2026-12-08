import { ENTITY_TYPES } from './entityTypes'
import { wikilinkNames } from './nextSession'
import type { VaultService } from './vault'

export interface EntityRow {
  entityType: string
  slug: string
  data: Record<string, unknown>
  body: string
}

export interface EntitySummary {
  entityType?: string
  slug: string
  name: string
  kind?: string
  status?: string
  tags?: string[]
  summary?: string
}

export interface BacklinkSummary extends EntitySummary {
  snippet?: string
}

export interface EntityContextBundle {
  entity: EntityRow
  linked: EntitySummary[]
  backlinks: BacklinkSummary[]
}

export interface PreloadedEntityBundle extends EntityContextBundle {
  source: 'mentioned' | 'viewing'
}

export function summarizeEntity(e: {
  entityType?: string
  slug: string
  data?: Record<string, unknown>
  body?: string
}): EntitySummary {
  const d = e.data ?? {}
  const kind = d.role ?? d.combatRole ?? d.locationType ?? d.factionType ?? d.itemType ?? d.category ?? d.sceneType ?? d.environmentType ?? d.class
  const text = String(d.hook ?? e.body ?? '').replace(/^#+ .*$/gm, '').replace(/\s+/g, ' ').trim()
  return {
    ...(e.entityType !== undefined ? { entityType: e.entityType } : {}),
    slug: e.slug,
    name: String(d.name ?? e.slug),
    ...(kind ? { kind: String(kind) } : {}),
    ...(d.status ? { status: String(d.status) } : {}),
    ...(Array.isArray(d.tags) && d.tags.length ? { tags: d.tags.map(String) } : {}),
    ...(text ? { summary: text.length > 160 ? `${text.slice(0, 160)}…` : text } : {}),
  }
}

export function extractWikilinksFromEntity(entity: { data: Record<string, unknown>; body: string }): string[] {
  const texts: string[] = [entity.body || '']
  for (const val of Object.values(entity.data ?? {})) {
    if (typeof val === 'string') {
      texts.push(val)
    } else if (Array.isArray(val)) {
      for (const item of val) {
        if (typeof item === 'string') texts.push(item)
      }
    }
  }
  const seen = new Set<string>()
  const names: string[] = []
  for (const text of texts) {
    for (const raw of wikilinkNames(text)) {
      const name = raw.trim()
      if (name && !seen.has(name)) {
        seen.add(name)
        names.push(name)
      }
    }
  }
  return names
}

export function extractStructuredSceneRefs(entity: {
  entityType: string
  data: Record<string, unknown>
}): Array<{ entityType: string; slug: string }> {
  if (entity.entityType !== 'scene') return []
  const refs: Array<{ entityType: string; slug: string }> = []
  if (Array.isArray(entity.data.adversaries)) {
    for (const item of entity.data.adversaries) {
      if (item && typeof item === 'object' && typeof (item as { slug?: unknown }).slug === 'string') {
        const a = item as { slug: string; type?: unknown }
        refs.push({ entityType: a.type === 'npc' ? 'npc' : 'adversary', slug: a.slug })
      }
    }
  }
  if (Array.isArray(entity.data.environments)) {
    for (const slug of entity.data.environments) {
      if (typeof slug === 'string' && slug) {
        refs.push({ entityType: 'environment', slug })
      }
    }
  }
  return refs
}

export function extractMentionSnippet(text: string, needles: string[], maxLen = 180): string | undefined {
  const collapsed = text.replace(/\s+/g, ' ').trim()
  if (!collapsed) return undefined

  const lower = collapsed.toLowerCase()
  let bestIdx = -1
  let bestLen = 0
  for (const needle of needles) {
    const clean = needle.trim()
    if (!clean) continue
    const idx = lower.indexOf(clean.toLowerCase())
    if (idx !== -1 && (bestIdx === -1 || idx < bestIdx)) {
      bestIdx = idx
      bestLen = clean.length
    }
  }
  if (bestIdx === -1) return undefined
  if (collapsed.length <= maxLen) return collapsed

  const half = Math.max(0, Math.floor((maxLen - bestLen) / 2))
  let start = Math.max(0, bestIdx - half)
  let end = Math.min(collapsed.length, start + maxLen)
  if (end === collapsed.length) {
    start = Math.max(0, end - maxLen)
  }

  if (start > 0) {
    const nextSpace = collapsed.indexOf(' ', start)
    if (nextSpace !== -1 && nextSpace < bestIdx) start = nextSpace + 1
  }
  if (end < collapsed.length) {
    const lastSpace = collapsed.lastIndexOf(' ', end)
    if (lastSpace > bestIdx + bestLen) end = lastSpace
  }

  const slice = collapsed.slice(start, end).trim()
  return `${start > 0 ? '…' : ''}${slice}${end < collapsed.length ? '…' : ''}`
}

export async function loadAllVaultEntities(vault: VaultService): Promise<EntityRow[]> {
  const perType = await Promise.all(
    ENTITY_TYPES.map(async (type) => {
      const list = await vault.listEntities(type)
      return list.map(e => ({ ...e, entityType: type }))
    }),
  )
  return perType.flat()
}

export async function buildEntityContextBundle(
  vault: VaultService,
  entityType: string,
  slug: string,
  opts?: { allEntities?: EntityRow[]; maxLinks?: number; maxBacklinks?: number },
): Promise<EntityContextBundle> {
  const maxLinks = opts?.maxLinks ?? 12
  const maxBacklinks = opts?.maxBacklinks ?? 12

  const cachedTarget = opts?.allEntities?.find(e => e.entityType === entityType && e.slug === slug)
  const target: EntityRow = cachedTarget ?? { ...(await vault.readEntity(entityType, slug)), entityType }
  const allEntities = opts?.allEntities ?? (await loadAllVaultEntities(vault))

  const byKey = new Map<string, EntityRow>()
  const byName = new Map<string, EntityRow>()
  const bySlugFallback = new Map<string, EntityRow>()

  for (const e of allEntities) {
    byKey.set(`${e.entityType}/${e.slug}`, e)
    const nameKey = String(e.data.name ?? e.slug).trim().toLowerCase()
    if (nameKey && !byName.has(nameKey)) byName.set(nameKey, e)
    const slugKey = e.slug.toLowerCase()
    if (slugKey && !bySlugFallback.has(slugKey)) bySlugFallback.set(slugKey, e)
  }

  const selfKey = `${entityType}/${slug}`
  const linkedKeys = new Set<string>()
  const linked: EntitySummary[] = []

  const addLinked = (candidate: EntityRow | undefined) => {
    if (!candidate || linked.length >= maxLinks) return
    const key = `${candidate.entityType}/${candidate.slug}`
    if (key === selfKey || linkedKeys.has(key)) return
    linkedKeys.add(key)
    linked.push(summarizeEntity(candidate))
  }

  for (const ref of extractStructuredSceneRefs(target)) {
    addLinked(byKey.get(`${ref.entityType}/${ref.slug}`))
  }
  for (const name of extractWikilinksFromEntity(target)) {
    const key = name.toLowerCase()
    addLinked(byName.get(key) ?? bySlugFallback.get(key))
  }

  const targetName = String(target.data.name ?? slug).trim()
  const targetNameLower = targetName.toLowerCase()
  const targetSlugLower = slug.toLowerCase()
  const needles = [`[[${targetName}]]`, targetName, `[[${slug}]]`, slug]

  const backlinks: BacklinkSummary[] = []
  for (const other of allEntities) {
    if (backlinks.length >= maxBacklinks) break
    const otherKey = `${other.entityType}/${other.slug}`
    if (otherKey === selfKey || linkedKeys.has(otherKey)) continue

    const hasWikilink = extractWikilinksFromEntity(other).some((n) => {
      const lower = n.toLowerCase()
      return lower === targetNameLower || lower === targetSlugLower
    })
    const hasSceneRef = !hasWikilink && extractStructuredSceneRefs(other).some(
      r => r.entityType === entityType && r.slug === slug,
    )
    const hasFieldRef = !hasWikilink && !hasSceneRef && Object.entries(other.data ?? {}).some(([k, v]) => {
      if (k === 'name' || k === 'slug') return false
      return typeof v === 'string' && v.trim().toLowerCase() === targetNameLower
    })

    if (!hasWikilink && !hasSceneRef && !hasFieldRef) continue

    const snippet = extractMentionSnippet(other.body, needles)
    backlinks.push({
      ...summarizeEntity(other),
      ...(snippet ? { snippet } : {}),
    })
  }

  return { entity: target, linked, backlinks }
}

export async function buildMultiEntityContext(
  vault: VaultService,
  targets: Array<{ entityType: string; slug: string; source: 'mentioned' | 'viewing' }>,
  opts?: { maxEntities?: number; maxLinks?: number; maxBacklinks?: number },
): Promise<PreloadedEntityBundle[]> {
  if (targets.length === 0) return []
  const maxEntities = opts?.maxEntities ?? 5

  const deduped = new Map<string, { entityType: string; slug: string; source: 'mentioned' | 'viewing' }>()
  for (const t of targets) {
    const key = `${t.entityType}/${t.slug}`
    const existing = deduped.get(key)
    if (!existing) {
      deduped.set(key, { ...t })
    } else if (t.source === 'mentioned' && existing.source !== 'mentioned') {
      existing.source = 'mentioned'
    }
  }

  const ordered = [...deduped.values()].slice(0, maxEntities)
  if (ordered.length === 0) return []

  const allEntities = await loadAllVaultEntities(vault)
  const existingKeys = new Set(allEntities.map(e => `${e.entityType}/${e.slug}`))

  const bundles: PreloadedEntityBundle[] = []
  for (const target of ordered) {
    if (!existingKeys.has(`${target.entityType}/${target.slug}`)) continue
    const bundle = await buildEntityContextBundle(vault, target.entityType, target.slug, {
      allEntities,
      maxLinks: opts?.maxLinks,
      maxBacklinks: opts?.maxBacklinks,
    })
    bundles.push({ ...bundle, source: target.source })
  }
  return bundles
}

function formatFrontmatterLines(data: Record<string, unknown>): string[] {
  const lines: string[] = []
  for (const [key, val] of Object.entries(data)) {
    if (key === 'name' || key === 'slug' || val === undefined || val === null || val === '') continue
    if (Array.isArray(val)) {
      if (val.length === 0) continue
      const formatted = val.every(item => typeof item !== 'object' || item === null)
        ? val.map(String).join(', ')
        : JSON.stringify(val)
      lines.push(`${key}: ${formatted}`)
    } else if (typeof val === 'object') {
      lines.push(`${key}: ${JSON.stringify(val)}`)
    } else {
      lines.push(`${key}: ${String(val)}`)
    }
  }
  return lines
}

function formatSingleBundle(bundle: PreloadedEntityBundle, maxBodyChars: number): string {
  const { entity, linked, backlinks, source } = bundle
  const label = source === 'mentioned' ? 'Mentioned' : 'Viewing'
  const name = String(entity.data.name ?? entity.slug)
  const parts: string[] = [`### [${label}] ${name} (${entity.entityType}/${entity.slug})`]

  const fmLines = formatFrontmatterLines(entity.data)
  if (fmLines.length) parts.push(fmLines.join(' | '))

  const body = entity.body.trim()
  if (body) {
    parts.push(
      body.length > maxBodyChars
        ? `${body.slice(0, maxBodyChars)}\n…[truncated; call read_entity for full text]`
        : body,
    )
  }

  if (linked.length) {
    parts.push('Linked entries:')
    for (const e of linked) {
      const meta = [e.kind, e.status].filter(Boolean).join(', ')
      const metaStr = meta ? ` (${meta})` : ''
      parts.push(`- ${e.entityType}/${e.slug} — ${e.name}${metaStr}${e.summary ? `: ${e.summary}` : ''}`)
    }
  }

  if (backlinks.length) {
    parts.push('Referenced by (backlinks):')
    for (const b of backlinks) {
      const excerpt = b.snippet ?? b.summary
      parts.push(`- ${b.entityType}/${b.slug} — ${b.name}${excerpt ? `: "${excerpt}"` : ''}`)
    }
  }

  return parts.join('\n')
}

export function formatEntityContextForPrompt(
  bundles: PreloadedEntityBundle[],
  opts?: { maxBodyChars?: number; maxTotalChars?: number },
): string {
  if (bundles.length === 0) return ''
  const maxBodyChars = opts?.maxBodyChars ?? 4000
  const maxTotalChars = opts?.maxTotalChars ?? 12000

  const header = '<quill-context>\nPreloaded vault entries with 1-hop links and backlinks. Use these directly instead of calling read_entity or search_entities for them.'
  const footer = '\n</quill-context>'
  let content = header

  for (let i = 0; i < bundles.length; i++) {
    const section = `\n\n${formatSingleBundle(bundles[i]!, maxBodyChars)}`
    const remaining = maxTotalChars - content.length - footer.length
    if (remaining <= 0) break

    if (section.length <= remaining) {
      content += section
    } else if (i === 0 && remaining > 120) {
      content += `${section.slice(0, remaining - 20).trimEnd()}\n…[truncated]`
      break
    } else {
      break
    }
  }

  return `${content}${footer}`
}
