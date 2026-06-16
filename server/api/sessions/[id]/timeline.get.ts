import { db } from '~/server/utils/dbInstance'

export default defineEventHandler((event) => {
  const id = Number(getRouterParam(event, 'id'))
  return db.getTimelineEvents(id)
})
