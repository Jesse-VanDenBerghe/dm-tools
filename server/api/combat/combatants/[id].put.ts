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

  const changes: string[] = []
  if (before.currentHp !== after.currentHp) changes.push(`HP ${before.currentHp} → ${after.currentHp}`)
  if (before.currentStress !== after.currentStress) changes.push(`Stress ${before.currentStress} → ${after.currentStress}`)
  if (before.armorSlotsUsed !== after.armorSlotsUsed) changes.push(`Armor used ${before.armorSlotsUsed} → ${after.armorSlotsUsed}`)
  if (before.currentHope !== after.currentHope) changes.push(`Hope ${before.currentHope} → ${after.currentHope}`)
  if (before.conditions !== after.conditions) {
    changes.push(`Conditions ${before.conditions || 'none'} → ${after.conditions || 'none'}`)
  }
  if (changes.length) {
    db.addTimelineEvent(before.sessionId, {
      eventType: before.conditions !== after.conditions ? 'condition_changed' : 'combatant_changed',
      content: `${before.name}: ${changes.join(' · ')}`,
      entityRef: before.pcSlug ?? undefined,
      sceneSlug: db.getActiveSceneSlug(before.sessionId),
    })
  }

  await persistPcCombatant(vault, after, { fields: Object.keys(updates) as PcCombatantField[] })

  return after
})
