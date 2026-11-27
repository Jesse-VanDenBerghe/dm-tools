import type { TokenImage } from '~/server/utils/tableTokens'
import { artOwnerType } from '~/utils/artOwner'

const pending = new Set<string>()

/**
 * Token art for any entity by type + slug, for small thumbnails next to names.
 * Each owner type is fetched once on first use and shared by every caller on the page.
 * shortcut: no refresh after art changes elsewhere; reload the page, or use useTokenImages where art is edited.
 */
export function useEntityTokens() {
  const api = useApi()
  const sets = useState<Record<string, Record<string, TokenImage>>>('entityTokens', () => ({}))

  function tokenFor(entityType: string | undefined, slug: string | undefined): TokenImage | undefined {
    // scenes use their scene image as art
    const owner = entityType === 'scene' ? 'scene' : artOwnerType(entityType)
    if (!owner || !slug) return undefined
    if (!(owner in sets.value) && import.meta.client && !pending.has(owner)) {
      pending.add(owner)
      api.get<Record<string, TokenImage>>(`/api/table/images/tokens?ownerType=${owner}`)
        .then((images) => { sets.value = { ...sets.value, [owner]: images } })
        .catch(() => { sets.value = { ...sets.value, [owner]: {} } })
        .finally(() => pending.delete(owner))
    }
    return sets.value[owner]?.[slug]
  }

  return { tokenFor }
}
