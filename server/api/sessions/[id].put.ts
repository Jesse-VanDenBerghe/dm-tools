import type { Database } from '~/server/utils/db'
import { combatId } from '~/server/utils/combatAttacks'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const id = combatId(getRouterParam(event, 'id'))

  const session = db.getSession(id)
  if (!session) {
    throw createError({ statusCode: 404, statusMessage: `Session not found: ${id}` })
  }

  const body = (await readBody(event)) ?? {}
  const { phase, title } = body

  if (phase) {
    const allowedPhases = ['prep', 'ready', 'recap']
    if (!allowedPhases.includes(phase)) {
      throw createError({
        statusCode: 400,
        statusMessage: `Phase '${phase}' cannot be set via PUT. Use /start to begin a session or /finish to end one.`,
      })
    }
    if ((phase === 'prep' || phase === 'ready') && session.phase !== 'prep' && session.phase !== 'ready') {
      throw createError({ statusCode: 409, statusMessage: 'Use /mark-prep with an explicit preserve or reset mode to return a running session to prep' })
    }
    if (phase === 'recap') {
      if (session.phase !== 'run' && session.phase !== 'recap') {
        throw createError({ statusCode: 400, statusMessage: 'Only a running session can begin recap' })
      }
      if (db.getActiveSceneSlug(id)) {
        throw createError({ statusCode: 409, statusMessage: 'Close the active scene before beginning recap' })
      }
      const combat = db.getCombatState(id)
      if (combat?.active) {
        db.endCombat(id)
        db.addTimelineEvent(id, {
          eventType: 'combat_ended',
          content: `Combat ended · Round ${combat.round} · Fear ${combat.fear}`,
        })
      }
    }
    db.updateSessionPhase(id, phase)
  }
  if (title !== undefined) db.updateSessionTitle(id, title)

  return db.getSession(id)
})
