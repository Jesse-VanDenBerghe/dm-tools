import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))
  const body = await readBody(event)

  const updates: Record<string, unknown> = {}
  if (body.currentHp !== undefined) updates.currentHp = body.currentHp
  if (body.conditions !== undefined) updates.conditions = body.conditions
  if (body.initiative !== undefined) updates.initiative = body.initiative

  db.updateCombatant(id, updates)

  return { success: true, id }
})
