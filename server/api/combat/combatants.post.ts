import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const body = await readBody(event)
  const { sessionId, name, initiative, maxHp, currentHp, isPlayer } = body

  if (!sessionId || !name) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required fields: sessionId, name',
    })
  }

  return db.addCombatant(sessionId, {
    name,
    initiative: initiative ?? 0,
    maxHp: maxHp ?? 0,
    currentHp: currentHp ?? maxHp ?? 0,
    isPlayer: isPlayer ?? false,
  })
})
