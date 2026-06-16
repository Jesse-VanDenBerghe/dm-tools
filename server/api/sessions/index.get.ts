import { db } from '~/server/utils/dbInstance'

export default defineEventHandler(() => {
  return db.listSessions()
})
