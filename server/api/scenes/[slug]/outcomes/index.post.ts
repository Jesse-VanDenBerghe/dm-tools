import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const slug = getRouterParam(event, 'slug')!
  const body = await readBody(event)
  const { title, description, sortOrder } = body

  if (!title) {
    throw createError({ statusCode: 400, statusMessage: 'Missing required field: title' })
  }

  return db.createSceneOutcome({
    sceneSlug: slug,
    title,
    description,
    sortOrder: sortOrder ?? 0,
  })
})
