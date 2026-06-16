import { db } from '~/server/utils/dbInstance'

export default defineEventHandler((event) => {
  const situationId = Number(getRouterParam(event, 'situationId'))

  db.deleteSituation(situationId)
  return { success: true }
})
