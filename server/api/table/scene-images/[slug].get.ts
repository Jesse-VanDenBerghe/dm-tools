import type { Database } from '~/server/utils/db'

export default defineEventHandler((event) => {
  const db = event.context.db as Database
  return db.listSceneImages(getRouterParam(event, 'slug')!).map(i => ({ ...i, url: `/api/table/images/${i.filename}` }))
})
