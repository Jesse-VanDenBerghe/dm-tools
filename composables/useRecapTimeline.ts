import type { TimelineEvent, TimelineEventEntity } from '~/server/utils/db'

export function useRecapTimeline(sessionId: number) {
  const api = useApi()
  const events = ref<TimelineEvent[]>([])
  const eventEntities = ref<Record<number, TimelineEventEntity[]>>({})

  async function refresh() {
    events.value = await api.get<TimelineEvent[]>(`/api/sessions/${sessionId}/timeline`)
    const entityMap: Record<number, TimelineEventEntity[]> = {}
    for (const e of events.value) {
      entityMap[e.id] = await api.get<TimelineEventEntity[]>(`/api/sessions/${sessionId}/timeline/${e.id}/entities`)
    }
    eventEntities.value = entityMap
  }

  async function addEvent(content: string, insertBeforeEventId: number | null = null) {
    const added = await api.post<TimelineEvent>(`/api/sessions/${sessionId}/timeline`, {
      eventType: 'free_note',
      content,
      noteKind: 'note',
      insertBeforeEventId,
    })
    const insertAt = insertBeforeEventId === null
      ? events.value.length
      : events.value.findIndex(event => event.id === insertBeforeEventId)
    events.value = [...events.value]
    events.value.splice(insertAt === -1 ? events.value.length : insertAt, 0, added)
    eventEntities.value = { ...eventEntities.value, [added.id]: [] }
    return added
  }

  async function reorderEvents(orderedIds: number[]) {
    const previousEvents = [...events.value]
    const eventById = new Map(previousEvents.map(event => [event.id, event]))
    if (orderedIds.length !== previousEvents.length || orderedIds.some(id => !eventById.has(id))) {
      throw new Error('Timeline order must include every event exactly once')
    }

    events.value = orderedIds.map(id => eventById.get(id)!)
    try {
      await api.put(`/api/sessions/${sessionId}/timeline/order`, { eventIds: orderedIds })
    } catch (error) {
      events.value = previousEvents
      throw error
    }
  }

  async function editEvent(id: number, editedContent: string) {
    await api.put(`/api/sessions/${sessionId}/timeline/${id}`, { editedContent })
    const idx = events.value.findIndex(e => e.id === id)
    if (idx !== -1) events.value[idx] = { ...events.value[idx]! as TimelineEvent, editedContent }
  }

  async function softDelete(id: number) {
    await api.put(`/api/sessions/${sessionId}/timeline/${id}`, { deleted: true })
    const idx = events.value.findIndex(e => e.id === id)
    if (idx !== -1) events.value[idx] = { ...events.value[idx]! as TimelineEvent, deleted: true }
  }

  async function restoreEvent(id: number) {
    await api.put(`/api/sessions/${sessionId}/timeline/${id}`, { deleted: false })
    const idx = events.value.findIndex(e => e.id === id)
    if (idx !== -1) events.value[idx] = { ...events.value[idx]! as TimelineEvent, deleted: false }
  }

  async function setEventEntities(eventId: number, entities: { entityType: string; entitySlug: string }[]) {
    const result = await api.put<TimelineEventEntity[]>(`/api/sessions/${sessionId}/timeline/${eventId}/entities`, { entities })
    eventEntities.value = { ...eventEntities.value, [eventId]: result }
  }

  const editedCount = computed(() => events.value.filter(e => e.editedContent !== null && !e.deleted).length)
  const deletedCount = computed(() => events.value.filter(e => e.deleted).length)

  return { events, eventEntities, refresh, addEvent, reorderEvents, editEvent, softDelete, restoreEvent, setEventEntities, editedCount, deletedCount }
}
