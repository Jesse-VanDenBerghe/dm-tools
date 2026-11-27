import { combatId } from '~/server/utils/combatAttacks'
import { applyEncounterAction } from '~/server/utils/encounterActions'

export default defineEventHandler(async event => {
  const body = await readBody(event)
  return applyEncounterAction(event.context.db, event.context.vault, combatId(getRouterParam(event, 'id'), 'actionId'), combatId(body?.sessionId), body?.useArmor, { outcomes: body?.outcomes, choices: body?.choices })
})
