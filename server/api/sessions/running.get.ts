import type { Database } from '~/server/utils/db'

// The session in the Run phase (at most one), for the app-wide "back to the run" shortcut.
export default defineEventHandler((event) => {
  const db = event.context.db as Database
  const s = db.listSessions().find(session => session.phase === 'run')
  return s ? { id: s.id, title: s.title || s.vaultSessionSlug || 'Untitled session' } : null
})
