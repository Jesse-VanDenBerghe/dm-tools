import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const slug = getRouterParam(event, 'slug')!
  const body = await readBody(event)
  const { description, anchorHeader, sortOrder } = body

  if (!description) {
    throw createError({ statusCode: 400, statusMessage: 'Missing required field: description' })
  }

  return db.createSceneBeat({
    sceneSlug: slug,
    description,
    anchorHeader: anchorHeader ?? null,
    sortOrder: sortOrder ?? 0,
  })
})
