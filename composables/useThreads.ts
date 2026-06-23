import type { Thread, ThreadDevelopment, ThreadEntity } from '~/server/utils/db'

export function useThreads() {
  const api = useApi()
  const threads = ref<Thread[]>([])
  const developments = ref<Record<number, ThreadDevelopment[]>>({})
  const threadEntities = ref<Record<number, ThreadEntity[]>>({})

  async function refresh() {
    threads.value = await api.get<Thread[]>('/api/threads')
    const devMap: Record<number, ThreadDevelopment[]> = {}
    const entMap: Record<number, ThreadEntity[]> = {}
    for (const t of threads.value) {
      devMap[t.id] = await api.get<ThreadDevelopment[]>(`/api/threads/${t.id}/developments`)
      entMap[t.id] = await api.get<ThreadEntity[]>(`/api/threads/${t.id}/entities`)
    }
    developments.value = devMap
    threadEntities.value = entMap
  }

  async function createThread(title: string, sourceSessionId?: number, description?: string) {
    const thread = await api.post<Thread>('/api/threads', { title, sourceSessionId, description })
    threads.value = [...threads.value, thread]
    developments.value = { ...developments.value, [thread.id]: [] }
    threadEntities.value = { ...threadEntities.value, [thread.id]: [] }
    return thread
  }

  async function updateThread(id: number, updates: Record<string, unknown>) {
    const updated = await api.put<Thread>(`/api/threads/${id}`, updates)
    const idx = threads.value.findIndex(t => t.id === id)
    if (idx !== -1) threads.value[idx] = updated
  }

  async function addDevelopment(threadId: number, sessionId: number, content: string) {
    const dev = await api.post<ThreadDevelopment>(`/api/threads/${threadId}/developments`, { sessionId, content })
    developments.value = {
      ...developments.value,
      [threadId]: [...(developments.value[threadId] ?? []), dev],
    }
    return dev
  }

  async function deleteDevelopment(threadId: number, devId: number) {
    await api.del(`/api/threads/${threadId}/developments/${devId}`)
    developments.value = {
      ...developments.value,
      [threadId]: (developments.value[threadId] ?? []).filter(d => d.id !== devId),
    }
  }

  async function setEntities(threadId: number, entities: { entityType: string; entitySlug: string }[]) {
    const result = await api.put<ThreadEntity[]>(`/api/threads/${threadId}/entities`, { entities })
    threadEntities.value = { ...threadEntities.value, [threadId]: result }
  }

  return { threads, developments, threadEntities, refresh, createThread, updateThread, addDevelopment, deleteDevelopment, setEntities }
}
