import { addReferenceCombatant } from '~/server/utils/combatRoster'

export default defineEventHandler(async (event) => {
  const { db } = event.context
  const body = await readBody(event)
  const { sessionId, name, maxHp, currentHp, maxStress, currentStress, armorSlots, armorSlotsUsed, conditions, notes, isPlayer, evasion, thresholdMajor, thresholdSevere, pcSlug, currentHope } = body

  if (body.referenceId !== undefined) {
    if (!Number.isInteger(sessionId) || !Number.isInteger(body.referenceId)) {
      throw createError({ statusCode: 400, statusMessage: 'Invalid sessionId or referenceId' })
    }
    return addReferenceCombatant(db, sessionId, body.referenceId)
  }

  if (!sessionId || !name) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required fields: sessionId, name',
    })
  }

  const safeThresholdMajor = Math.max(0, Number(thresholdMajor) || 0)
  const safeThresholdSevere = Math.max(safeThresholdMajor, Number(thresholdSevere) || 0)

  return db.addCombatant(sessionId, {
    name,
    maxHp: maxHp ?? 0,
    currentHp: currentHp ?? maxHp ?? 0,
    maxStress: maxStress ?? 0,
    currentStress: currentStress ?? 0,
    armorSlots: armorSlots ?? 0,
    armorSlotsUsed: armorSlotsUsed ?? 0,
    conditions: typeof conditions === 'string' ? conditions : '',
    notes: typeof notes === 'string' ? notes.trim() : '',
    isPlayer: isPlayer ?? false,
    evasion: evasion ?? 0,
    thresholdMajor: safeThresholdMajor,
    thresholdSevere: safeThresholdSevere,
    pcSlug,
    currentHope: currentHope ?? 0,
  })
})
