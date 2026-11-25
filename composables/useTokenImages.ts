import type { ArtOwnerType } from '~/utils/artOwner'
import type { TokenImage } from '~/server/utils/tableTokens'

/** Token pictures of one owner type keyed by entity slug; refetched when the tab becomes visible again. */
export function useTokenImages(ownerType: ArtOwnerType) {
  const api = useApi()
  const images = ref<Record<string, TokenImage>>({})

  async function refresh() {
    try { images.value = await api.get<Record<string, TokenImage>>(`/api/table/images/tokens?ownerType=${ownerType}`) } catch { images.value = {} }
  }
  const onVisible = () => { if (document.visibilityState === 'visible') refresh() }
  onMounted(() => { refresh(); document.addEventListener('visibilitychange', onVisible) })
  onBeforeUnmount(() => document.removeEventListener('visibilitychange', onVisible))

  return { images, refresh }
}
