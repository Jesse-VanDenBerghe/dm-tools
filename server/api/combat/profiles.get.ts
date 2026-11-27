import { combatId, getCombatProfiles } from '~/server/utils/combatAttacks'
import { featureUsage } from '~/server/utils/encounterActions'

export default defineEventHandler(event => {
  const { db } = event.context
  const sessionId = combatId(getQuery(event).sessionId)
  return getCombatProfiles(db, sessionId).map(profile => ({ ...profile, usage: featureUsage(db, sessionId, { kind: 'adversary', combatantId: profile.combatantId }) }))
})
