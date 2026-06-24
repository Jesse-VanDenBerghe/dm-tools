import type { TimelineEvent } from '~/server/utils/db'

export function useTimeline(sessionId: number) {
  const api = useApi()
  const events = ref<TimelineEvent[]>([])

  async function refresh() {
    events.value = await api.get<TimelineEvent[]>(`/api/sessions/${sessionId}/timeline`)
  }

  async function addEvent(input: { eventType: string; content: string; entityRef?: string; entityType?: string; beatId?: number }) {
    const event = await api.post<TimelineEvent>(`/api/sessions/${sessionId}/timeline`, input)
    events.value.push(event)
    return event
  }

  async function addFreeNote(content: string) {
    return addEvent({ eventType: 'free_note', content })
  }

  return { events, addEvent, addFreeNote, refresh }
}
