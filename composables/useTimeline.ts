import type { TimelineEvent } from '~/server/utils/db'
import type { QuickNoteKind } from '~/types/daggerheart'

export function useTimeline(sessionId: number) {
  const api = useApi()
  const events = ref<TimelineEvent[]>([])

  async function refresh() {
    events.value = await api.get<TimelineEvent[]>(`/api/sessions/${sessionId}/timeline`)
  }

  async function addEvent(input: {
    eventType: string
    content: string
    entityRef?: string
    entityType?: string
    beatId?: number
    noteKind?: QuickNoteKind
    followUp?: boolean
    entities?: Array<{ entityType: string; entitySlug: string }>
    metadata?: Record<string, unknown>
  }) {
    const event = await api.post<TimelineEvent>(`/api/sessions/${sessionId}/timeline`, input)
    events.value.push(event)
    return event
  }

  async function addFreeNote(content: string) {
    return addEvent({ eventType: 'free_note', content })
  }

  return { events, addEvent, addFreeNote, refresh }
}
