import type { TimelineEvent } from '~/server/utils/db'

export interface TimelineToast {
  id: string
  content: string
  /** reminders come from feature Remember steps: copper, and they stay until dismissed */
  kind?: 'reminder'
  title?: string
}

export function useTimelineToasts() {
  const notices = useState<TimelineToast[]>('timeline-toasts', () => [])

  function added(event: TimelineEvent) {
    if (event.deleted) return
    const id = `${event.sessionId}:${event.id}`
    if (notices.value.some(notice => notice.id === id)) return
    notices.value = [...notices.value, { id, content: event.editedContent ?? event.content }]
  }

  function remind(id: string, content: string, title: string) {
    if (notices.value.some(notice => notice.id === id)) return
    // reminders go first so the three visible slots never hide them behind timeline updates
    notices.value = [{ id, content, title, kind: 'reminder' }, ...notices.value]
  }

  function dismiss(id: string) {
    notices.value = notices.value.filter(notice => notice.id !== id)
  }

  return { notices, added, remind, dismiss }
}
