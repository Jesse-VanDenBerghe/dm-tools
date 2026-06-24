import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))
  const body = await readBody(event)
  const { eventType, content, entityRef, entityType, beatId } = body

  if (!eventType || !content) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required fields: eventType, content',
    })
  }

  const created = db.addTimelineEvent(id, {
    eventType,
    content,
    entityRef,
    beatId,
  })

  if (entityRef && entityType) {
    db.setTimelineEventEntities(created.id, [{ entityType, entitySlug: entityRef }])
  }

  return created
})
