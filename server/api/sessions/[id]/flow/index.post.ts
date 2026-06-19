import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))
  const body = await readBody(event)
  const { blockType, sceneSlug, content, sortOrder } = body

  if (!blockType) {
    throw createError({ statusCode: 400, statusMessage: 'Missing required field: blockType' })
  }

  if (!['scene', 'note', 'backup'].includes(blockType)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid blockType. Must be: scene, note, or backup' })
  }

  return db.createFlowBlock(id, {
    blockType,
    sceneSlug,
    content,
    sortOrder: sortOrder ?? 0,
  })
})
