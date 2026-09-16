export default defineEventHandler(async (event) => {
  const { db } = event.context
  const body = await readBody(event)
  const { sessionId, name, maxHp, currentHp, maxStress, currentStress, armorSlots, armorSlotsUsed, isPlayer, evasion, thresholdMajor, thresholdSevere, pcSlug, currentHope } = body

  if (!sessionId || !name) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required fields: sessionId, name',
    })
  }

  return db.addCombatant(sessionId, {
    name,
    maxHp: maxHp ?? 0,
    currentHp: currentHp ?? maxHp ?? 0,
    maxStress: maxStress ?? 0,
    currentStress: currentStress ?? 0,
    armorSlots: armorSlots ?? 0,
    armorSlotsUsed: armorSlotsUsed ?? 0,
    isPlayer: isPlayer ?? false,
    evasion: evasion ?? 0,
    thresholdMajor: thresholdMajor ?? 0,
    thresholdSevere: thresholdSevere ?? 0,
    pcSlug,
    currentHope: currentHope ?? 0,
  })
})
