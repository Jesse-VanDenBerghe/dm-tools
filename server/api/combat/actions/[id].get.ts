import { combatId } from '~/server/utils/combatAttacks'
import { getEncounterAction } from '~/server/utils/encounterActions'

export default defineEventHandler(event => {
  return getEncounterAction(event.context.db, combatId(getRouterParam(event, 'id'), 'actionId'), combatId(getQuery(event).sessionId))
})
