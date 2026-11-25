import { applyCombatAttack, combatId } from '~/server/utils/combatAttacks'

export default defineEventHandler(async event => {
  const body = await readBody(event)
  return applyCombatAttack(event.context.db, event.context.vault, combatId(getRouterParam(event, 'id'), 'attackId'), combatId(body?.sessionId), body?.useArmor)
})
