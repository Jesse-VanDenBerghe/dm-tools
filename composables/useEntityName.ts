// The vault name ("Ásdís Hrólfsdóttir") and frontmatter of an entity, for places that only hold its type and slug.
// Both stay empty until loaded, or when the entity does not exist yet (e.g. a proposed new NPC).
export function useEntityName(type: Ref<string | undefined>, slug: Ref<string | undefined>) {
  const api = useApi()
  const name = ref('')
  const data = ref<Record<string, unknown> | null>(null)
  watch([type, slug], async ([t, s]) => {
    name.value = ''
    data.value = null
    if (!t || !s) return
    try {
      const entity = await api.get<{ data: Record<string, unknown> }>(`/api/vault/${t}/${s}`)
      if (type.value === t && slug.value === s) {
        data.value = entity.data
        name.value = String(entity.data.name ?? '')
      }
    } catch { /* new entity: caller falls back to the proposed name or slug */ }
  }, { immediate: true })
  return { name, data }
}
