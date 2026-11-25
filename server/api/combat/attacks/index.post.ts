import { createCombatAttack } from '~/server/utils/combatAttacks'

export default defineEventHandler(async event => {
  return createCombatAttack(event.context.db, await readBody(event))
})
