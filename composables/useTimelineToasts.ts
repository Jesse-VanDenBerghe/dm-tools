import type { TimelineEvent } from '~/server/utils/db'

export interface TimelineToast {
  id: string
  content: string
}

export function useTimelineToasts() {
  const notices = useState<TimelineToast[]>('timeline-toasts', () => [])

  function added(event: TimelineEvent) {
    if (event.deleted) return
    const id = `${event.sessionId}:${event.id}`
    if (notices.value.some(notice => notice.id === id)) return
    notices.value = [...notices.value, { id, content: event.editedContent ?? event.content }]
  }

  function dismiss(id: string) {
    notices.value = notices.value.filter(notice => notice.id !== id)
  }

  return { notices, added, dismiss }
}
