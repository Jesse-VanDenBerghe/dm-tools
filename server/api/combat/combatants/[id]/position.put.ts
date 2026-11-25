import { parsePositionBody } from '~/server/utils/tableTokens'

export default defineEventHandler(async (event) => {
  const { db } = event.context
  const id = Number(getRouterParam(event, 'id'))
  const pos = parsePositionBody(await readBody(event))
  if (!pos.ok) throw createError({ statusCode: 400, statusMessage: 'x and y must both be finite numbers, or both null' })
  if (!db.getCombatant(id)) throw createError({ statusCode: 404, statusMessage: 'Combatant not found' })
  db.setCombatantPosition(id, pos.x, pos.y)
  return db.getCombatant(id)
})
