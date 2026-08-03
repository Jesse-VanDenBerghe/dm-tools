export default defineEventHandler(async (event) => {
  const { db } = event.context
  const id = Number(getRouterParam(event, 'id'))
  const body = await readBody(event)

  const updates: Record<string, unknown> = {}
  if (body.currentHp !== undefined) updates.currentHp = body.currentHp
  if (body.currentStress !== undefined) updates.currentStress = body.currentStress
  if (body.armorSlotsUsed !== undefined) updates.armorSlotsUsed = body.armorSlotsUsed
  if (body.conditions !== undefined) updates.conditions = body.conditions

  db.updateCombatant(id, updates)

  return { success: true, id }
})
