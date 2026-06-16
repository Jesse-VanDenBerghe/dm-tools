import type { Database } from '~/server/utils/db'

export default defineEventHandler((event) => {
  const db = event.context.db as Database
  const situationId = Number(getRouterParam(event, 'situationId'))

  db.deleteSituation(situationId)
  return { success: true }
})
