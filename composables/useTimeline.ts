import type { TimelineEvent } from '~/server/utils/db'
import type { QuickNoteKind } from '~/types/daggerheart'

export function useTimeline(sessionId: number, options: { notify?: boolean } = {}) {
  const api = useApi()
  const events = ref<TimelineEvent[]>([])
  const toasts = options.notify ? useTimelineToasts() : null
  const seenIds = new Set<number>()
  let initialized = false
  let refreshId = 0

  function remember(event: TimelineEvent, notify: boolean) {
    if (seenIds.has(event.id)) return
    seenIds.add(event.id)
    if (notify) toasts?.added(event)
  }

  async function refresh() {
    const id = ++refreshId
    const latest = await api.get<TimelineEvent[]>(`/api/sessions/${sessionId}/timeline`)
    if (id !== refreshId) return
    for (const event of latest) remember(event, initialized)
    events.value = latest
    initialized = true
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
    refreshId++
    remember(event, true)
    if (!events.value.some(existing => existing.id === event.id)) events.value.push(event)
    return event
  }

  return { events, addEvent, refresh }
}
