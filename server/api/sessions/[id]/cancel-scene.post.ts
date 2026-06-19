import type { Database } from '~/server/utils/db'

export default defineEventHandler((event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))
  db.setActiveSceneSlug(id, null)
  return { activeSceneSlug: null }
})
