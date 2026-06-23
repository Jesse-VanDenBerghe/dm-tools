import type { Database } from '~/server/utils/db'

export default defineEventHandler((event) => {
  const db = event.context.db as Database

  const sessions = db.listSessions()
  const lastFinished = sessions.find(s => s.phase === 'finished')

  if (!lastFinished) return null

  const recap = db.getSessionRecap(lastFinished.id)
  return { session: lastFinished, recap }
})
