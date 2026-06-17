import type { Database } from '~/server/utils/db'

export default defineEventHandler((event) => {
  const db = event.context.db as Database
  const query = getQuery(event)
  const status = query.status as string | undefined
  return db.listThreads(status)
})
