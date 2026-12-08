import type { Database } from '~/server/utils/db'
import { parsePositionBody } from '~/server/utils/tableTokens'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))
  const pos = parsePositionBody(await readBody(event))
  if (!pos.ok) throw createError({ statusCode: 400, statusMessage: 'x and y must both be finite numbers, or both null' })
  if (!db.getMapToken(id)) throw createError({ statusCode: 404, statusMessage: 'Map token not found' })
  db.setMapTokenPosition(id, pos.x, pos.y)
  return db.getMapToken(id)
})
