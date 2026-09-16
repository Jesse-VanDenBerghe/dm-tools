import type { Database } from '~/server/utils/db'
import type { VaultService } from '~/server/utils/vault'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const vault = event.context.vault as VaultService
  const body = await readBody(event)
  const { sessionId } = body

  if (!sessionId) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required field: sessionId',
    })
  }

  const pcs = await vault.listEntities('pc')
  db.ensureCombatState(sessionId, pcs.length)

  for (const c of db.getCombatants(sessionId)) {
    db.removeCombatant(c.id)
  }

  db.startCombat(sessionId)

  for (const pc of pcs) {
    const maxHp = Number(pc.data.max_hp) || 0
    const maxStress = Number(pc.data.max_stress) || 0
    const armorSlots = Number(pc.data.armor_slots) || 0
    db.addCombatant(sessionId, {
      name: (pc.data.name as string) ?? pc.slug,
      maxHp,
      currentHp: maxHp,
      maxStress,
      currentStress: 0,
      armorSlots,
      armorSlotsUsed: 0,
      isPlayer: true,
      evasion: Number(pc.data.evasion) || 0,
      thresholdMajor: Number(pc.data.threshold_major) || 0,
      thresholdSevere: Number(pc.data.threshold_severe) || 0,
      pcSlug: pc.slug,
      currentHope: Number(pc.data.current_hope ?? pc.data.hope) || 0,
    })
  }

  db.addTimelineEvent(sessionId, {
    eventType: 'combat_started',
    content: 'Combat started',
    sceneSlug: db.getActiveSceneSlug(sessionId),
  })

  const state = db.getCombatState(sessionId)
  const combatants = db.getCombatants(sessionId)

  return { state, combatants }
})
