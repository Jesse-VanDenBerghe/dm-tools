export function usePartyRoster() {
  const api = useApi()
  const pcs = ref<Array<{ data: Record<string, unknown>; slug: string }>>([])

  async function refresh() {
    try {
      pcs.value = await api.get<Array<{ data: Record<string, unknown>; slug: string }>>('/api/vault/entities?type=pc')
    } catch {
      pcs.value = []
    }
  }

  return { pcs, refresh }
}
