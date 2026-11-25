import { combatId, getCombatProfiles } from '~/server/utils/combatAttacks'

export default defineEventHandler(event => {
  return getCombatProfiles(event.context.db, combatId(getQuery(event).sessionId))
})
