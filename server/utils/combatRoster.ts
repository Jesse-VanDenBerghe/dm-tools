import type { Database } from '~/server/utils/db'
import type { VaultService } from '~/server/utils/vault'
import { createError } from 'h3'
import { readSceneEncounterInputs } from '~/server/utils/encounterRoster'

export function addReferenceCombatant(db: Database, sessionId: number, referenceId: number) {
  const reference = db.listSessionReferences(sessionId).find(item => item.id === referenceId)
  if (!reference) throw createError({ statusCode: 404, statusMessage: 'Session reference not found' })
  if (reference.referenceType !== 'adversary') {
    throw createError({ statusCode: 400, statusMessage: 'Only adversaries can be added to combat' })
  }
  if (!db.getCombatState(sessionId)?.active) {
    throw createError({ statusCode: 409, statusMessage: 'Combat is not active for this session' })
  }
  const statNotes = reference.statBlock
    ? Object.entries(reference.statBlock).map(([key, value]) => `${key}: ${typeof value === 'object' ? JSON.stringify(value) : String(value)}`).join('\n')
    : ''
  return db.addCombatant(sessionId, {
    name: reference.label,
    maxHp: reference.maxHp,
    currentHp: reference.maxHp,
    maxStress: reference.maxStress,
    currentStress: 0,
    armorSlots: reference.armorSlots,
    evasion: reference.evasion,
    thresholdMajor: reference.thresholdMajor,
    thresholdSevere: reference.thresholdSevere,
    isPlayer: false,
    ...(reference.sourceEntitySlug ? { sourceSlug: reference.sourceEntitySlug, sourceType: reference.sourceType } : {}),
    notes: [statNotes, reference.details].filter(Boolean).join('\n\n'),
    ...(reference.statBlock ? { statBlock: reference.statBlock } : {}),
    features: reference.details ?? '',
  })
}

export async function syncSessionPcCombatants(db: Database, vault: VaultService, sessionId: number): Promise<void> {
  const pcs = await vault.listEntities('pc')
  syncPcCombatants(db, pcs, sessionId)
}

function syncPcCombatants(db: Database, pcs: Awaited<ReturnType<VaultService['listEntities']>>, sessionId: number): void {
  const existingCombatants = db.getCombatants(sessionId)

  for (const pc of pcs) {
    const maxHp = Number(pc.data.max_hp) || 0
    const maxStress = Number(pc.data.max_stress) || 0
    const armorSlots = Number(pc.data.armor_slots) || 0
    const existing = existingCombatants.find(combatant => combatant.pcSlug === pc.slug)
    if (existing) {
      db.syncPcCombatant(pc.slug, {
        maxHp,
        maxStress,
        armorSlots,
        evasion: Number(pc.data.evasion) || 0,
        thresholdMajor: Number(pc.data.threshold_major) || 0,
        thresholdSevere: Number(pc.data.threshold_severe) || 0,
        currentHope: Number(pc.data.current_hope ?? pc.data.hope) || 0,
      })
      continue
    }

    db.addCombatant(sessionId, {
      name: (pc.data.name as string) ?? pc.slug,
      maxHp,
      currentHp: pc.data.current_hp === undefined ? maxHp : Math.max(0, Math.min(maxHp, Number(pc.data.current_hp) || 0)),
      maxStress,
      currentStress: Math.max(0, Math.min(maxStress, Number(pc.data.current_stress) || 0)),
      armorSlots,
      armorSlotsUsed: Math.max(0, Math.min(armorSlots, Number(pc.data.armor_slots_used) || 0)),
      conditions: typeof pc.data.conditions === 'string' ? pc.data.conditions : '',
      isPlayer: true,
      evasion: Number(pc.data.evasion) || 0,
      thresholdMajor: Number(pc.data.threshold_major) || 0,
      thresholdSevere: Number(pc.data.threshold_severe) || 0,
      pcSlug: pc.slug,
      sourceSlug: pc.slug,
      currentHope: Number(pc.data.current_hope ?? pc.data.hope) || 0,
    })
  }
}

export async function startSceneCombat(db: Database, vault: VaultService, sessionId: number, sceneSlug: string, endActiveCombat = false) {
  if (!db.getSession(sessionId)) throw createError({ statusCode: 404, statusMessage: 'Session not found' })
  const inputs = await readSceneEncounterInputs(vault, sceneSlug)
  if (!inputs.length) throw createError({ statusCode: 400, statusMessage: 'The scene has no attached encounter' })
  const pcs = await vault.listEntities('pc')

  return db.transaction(() => {
    const previous = db.getCombatState(sessionId)
    if (previous?.active && !endActiveCombat) {
      throw createError({ statusCode: 409, statusMessage: 'End the current combat before starting this scene encounter' })
    }
    if (previous?.active) {
      db.endCombat(sessionId)
      db.addTimelineEvent(sessionId, {
        eventType: 'combat_ended',
        content: 'Combat ended',
        sceneSlug: db.getActiveSceneSlug(sessionId),
      })
    }
    for (const combatant of db.getCombatants(sessionId)) {
      if (!combatant.isPlayer) db.removeCombatant(combatant.id)
    }
    db.ensureCombatState(sessionId, pcs.length)
    db.startCombat(sessionId)
    syncPcCombatants(db, pcs, sessionId)
    // fresh snapshots replace this scene's earlier roster copies instead of piling up
    for (const reference of db.listSessionReferences(sessionId)) {
      if (reference.sourceSceneSlug === sceneSlug) db.deleteSessionReference(reference.id)
    }
    const references = db.importSessionReferences(sessionId, inputs)
    for (const reference of references) {
      if (reference.referenceType === 'adversary') addReferenceCombatant(db, sessionId, reference.id)
    }
    db.setCombatEnvironmentReferences(sessionId, references.filter(reference => reference.referenceType === 'environment').map(reference => reference.id))
    db.addTimelineEvent(sessionId, { eventType: 'combat_started', content: 'Combat started', sceneSlug })
    return { state: db.getCombatState(sessionId), combatants: db.getCombatants(sessionId) }
  })
}
