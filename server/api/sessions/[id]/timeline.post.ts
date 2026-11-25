import type { Database } from '~/server/utils/db'
import { QUICK_NOTE_KINDS } from '~/types/daggerheart'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))
  const body = await readBody(event)
  const { eventType, content, entityRef, entityType, beatId, noteKind, followUp, entities, metadata, insertBeforeEventId } = body

  if (!eventType || !content) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required fields: eventType, content',
    })
  }

  if (noteKind !== undefined && !QUICK_NOTE_KINDS.includes(noteKind)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid note kind' })
  }

  if (insertBeforeEventId !== undefined && insertBeforeEventId !== null) {
    if (!Number.isSafeInteger(insertBeforeEventId)) {
      throw createError({ statusCode: 400, statusMessage: 'Invalid timeline insertion point' })
    }
    const target = db.getTimelineEvent(insertBeforeEventId)
    if (!target || target.sessionId !== id) {
      throw createError({ statusCode: 400, statusMessage: 'Invalid timeline insertion point' })
    }
  }

  const sceneSlug = db.getActiveSceneSlug(id)
  let created = db.addTimelineEvent(id, {
    eventType,
    content,
    entityRef,
    beatId,
    noteKind,
    sceneSlug,
    metadata,
    ...(insertBeforeEventId != null ? { insertBeforeEventId } : {}),
  })

  const linkedEntities = Array.isArray(entities)
    ? entities.filter(e => e?.entityType && e?.entitySlug)
    : entityRef && entityType
      ? [{ entityType, entitySlug: entityRef }]
      : []
  if (linkedEntities.length) {
    db.setTimelineEventEntities(created.id, linkedEntities)
  }

  if (followUp) {
    db.createFollowUp(id, {
      timelineEventId: created.id,
      kind: noteKind ?? 'note',
      content,
      sceneSlug,
    })
    created = db.getTimelineEvent(created.id)!
  }

  return created
})
