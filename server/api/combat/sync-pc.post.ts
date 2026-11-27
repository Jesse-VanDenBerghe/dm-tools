export default defineEventHandler(async (event) => {
  const { db } = event.context
  const body = await readBody(event)
  const { pcSlug, data } = body

  if (!pcSlug || !data) {
    throw createError({ statusCode: 400, statusMessage: 'Missing pcSlug or data' })
  }

  const updated = db.syncPcCombatant(pcSlug, {
    maxHp: data.max_hp !== undefined ? Number(data.max_hp) : undefined,
    maxStress: data.max_stress !== undefined ? Number(data.max_stress) : undefined,
    armorSlots: data.armor_slots !== undefined ? Number(data.armor_slots) : undefined,
    evasion: data.evasion !== undefined ? Number(data.evasion) : undefined,
    thresholdMajor: data.threshold_major !== undefined ? Number(data.threshold_major) : undefined,
    thresholdSevere: data.threshold_severe !== undefined ? Number(data.threshold_severe) : undefined,
    currentHope: data.current_hope !== undefined ? Number(data.current_hope) : undefined,
  })

  return { synced: !!updated, combatant: updated }
})
