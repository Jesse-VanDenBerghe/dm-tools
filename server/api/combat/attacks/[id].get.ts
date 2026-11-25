import { combatId, getCombatAttack } from '~/server/utils/combatAttacks'

export default defineEventHandler(event => {
  return getCombatAttack(event.context.db, combatId(getRouterParam(event, 'id'), 'attackId'), combatId(getQuery(event).sessionId))
})
