import type { Database } from '~/server/utils/db'

export default defineEventHandler((event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))

  db.setActiveSceneSlug(id, null)

  const events = db.getTimelineEvents(id)
  const activateEvent = [...events].reverse().find(e => e.eventType === 'scene_activated')
  if (activateEvent) {
    db.deleteTimelineEvent(activateEvent.id)
  }

  return { activeSceneSlug: null }
})
