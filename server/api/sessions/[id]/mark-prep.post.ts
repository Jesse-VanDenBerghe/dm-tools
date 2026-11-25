import type { Database } from '~/server/utils/db'
import { combatId, queueCombatApply } from '~/server/utils/combatAttacks'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const id = combatId(getRouterParam(event, 'id'))
  const body = (await readBody(event)) ?? {}
  if (typeof body !== 'object' || Array.isArray(body)) {
    throw createError({ statusCode: 400, statusMessage: 'Expected an object with mode preserve or reset' })
  }
  return queueCombatApply(db, async () => db.markSessionPrep(id, body.mode))
})
