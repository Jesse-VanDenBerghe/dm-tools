import type { Ref } from 'vue'
import { ENTITY_TYPE_ICONS } from '~/types/entities'

/**
 * Extracts wikilinks from an entity's body and frontmatter data, resolves
 * each name to its entity type and slug, and provides helpers for rendering
 * coloured clickable links.
 *
 * @param entitySource - A reactive ref that holds the entity to scan for
 *   wikilinks. Must have at least `body` (markdown string) and `data`
 *   (frontmatter record). Pass `null` when no entity is loaded.
 */
export function useWikilinks(
  entitySource: Ref<{ body: string; data: Record<string, unknown> } | null | undefined>,
) {
  const api = useApi()
  const resolvedEntities = ref<Record<string, { entityType: string; slug: string }>>({})

  function extractWikilinks(): string[] {
    if (!entitySource.value) return []
    const names = new Set<string>()
    const sources = [
      entitySource.value.body ?? '',
      ...Object.values(entitySource.value.data).map(v => String(v ?? '')),
    ]
    for (const str of sources) {
      for (const m of str.matchAll(/\[\[([^\]|]+?)(?:\|[^\]]+)?\]\]/g)) {
        if (m[1]) names.add(m[1])
      }
    }
    return [...names]
  }

  watch(
    entitySource,
    (val) => {
      if (!val) {
        resolvedEntities.value = {}
        return
      }
      for (const name of extractWikilinks()) {
        if (resolvedEntities.value[name]) continue
        api
          .get<{ entityType: string; slug: string }>(
            `/api/vault/resolve/${encodeURIComponent(name)}`,
          )
          .then(r => {
            resolvedEntities.value[name] = r
          })
          .catch(() => {})
      }
    },
    { immediate: true },
  )

  function entityLinkColor(name: string): string {
    const type = resolvedEntities.value[name]?.entityType
    if (!type) return 'var(--text-secondary)'
    return useEntityColor(type).value.color
  }

  function openEntity(name: string) {
    const resolved = resolvedEntities.value[name]
    if (resolved?.entityType) {
      const { open } = useSlideOver()
      open(resolved.entityType, resolved.slug)
    }
  }

  const groupedEntities = computed(() => {
    const wikilinks = extractWikilinks()
    if (!wikilinks.length) return []
    const groups: Record<string, string[]> = {}
    for (const name of wikilinks) {
      const type = resolvedEntities.value[name]?.entityType ?? 'unknown'
      if (!groups[type]) groups[type] = []
      groups[type].push(name)
    }
    const order = ['pc', 'npc', 'adversary', 'environment', 'location', 'faction', 'item', 'lore', 'scene', 'gmnote']
    return order
      .filter(t => groups[t])
      .map(t => ({ type: t, icon: ENTITY_TYPE_ICONS[t], entities: groups[t] }))
  })

  return {
    resolvedEntities,
    extractWikilinks,
    entityLinkColor,
    openEntity,
    groupedEntities,
  }
}
