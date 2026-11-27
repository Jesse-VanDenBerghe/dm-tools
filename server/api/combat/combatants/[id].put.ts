import type { VaultService } from '~/server/utils/vault'
import { syncStressVulnerableCondition } from '~/server/utils/daggerheart'
import { persistPcCombatant, type PcCombatantField } from '~/server/utils/pcState'

export default defineEventHandler(async (event) => {
  const { db } = event.context
  const vault = event.context.vault as VaultService
  const id = Number(getRouterParam(event, 'id'))
  const body = await readBody(event)
  const before = db.getCombatant(id)
  if (!before) {
    throw createError({ statusCode: 404, statusMessage: 'Combatant not found' })
  }

  const updates: Record<string, unknown> = {}
  if (body.currentHp !== undefined) updates.currentHp = Math.max(0, Math.min(before.maxHp, Math.trunc(Number(body.currentHp) || 0)))
  if (body.currentStress !== undefined) updates.currentStress = Math.max(0, Math.min(before.maxStress, Math.trunc(Number(body.currentStress) || 0)))
  if (body.armorSlotsUsed !== undefined) updates.armorSlotsUsed = Math.max(0, Math.min(before.armorSlots, Math.trunc(Number(body.armorSlotsUsed) || 0)))
  if (body.conditions !== undefined) updates.conditions = body.conditions
  if (body.currentHope !== undefined) updates.currentHope = body.currentHope
  if (updates.currentStress !== undefined && body.conditions === undefined) {
    updates.conditions = syncStressVulnerableCondition(before.conditions, updates.currentStress as number, before.maxStress)
  }

  db.updateCombatant(id, updates)
  const after = db.getCombatant(id)
  if (!after) throw createError({ statusCode: 404, statusMessage: 'Combatant not found after update' })

  // HP, Stress, Armor, Hope and conditions are live tracking, not story: they are not logged to the timeline

  await persistPcCombatant(vault, after, { fields: Object.keys(updates) as PcCombatantField[] })

  return after
})
