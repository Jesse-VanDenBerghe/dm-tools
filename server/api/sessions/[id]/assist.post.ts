import type { Database } from '~/server/utils/db'
import { resolveDaggerheartDamage, clampInt, syncStressVulnerableCondition } from '~/server/utils/daggerheart'
import type { VaultService } from '~/server/utils/vault'
import { persistPcCombatant } from '~/server/utils/pcState'
import { pullEncounterReference, pullSceneReferences } from '~/server/utils/encounterRoster'
import {
  COUNTDOWN_TYPES,
  FOLLOW_UP_STATUSES,
  QUICK_NOTE_KINDS,
  TABLE_VISIBILITIES,
  ENCOUNTER_ENTITY_TYPES,
  type DeathMoveType,
} from '~/types/daggerheart'

function requireText(value: unknown, field: string): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw createError({ statusCode: 400, statusMessage: `Missing required field: ${field}` })
  }
  return value.trim()
}

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const vault = event.context.vault as VaultService
  const sessionId = Number(getRouterParam(event, 'id'))
  const body = await readBody(event)
  const action = body?.action

  if (!Number.isInteger(sessionId)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid session id' })
  }

  if (action === 'follow-up-status') {
    if (!FOLLOW_UP_STATUSES.includes(body.status)) {
      throw createError({ statusCode: 400, statusMessage: 'Invalid follow-up status' })
    }
    const followUp = db.getFollowUp(Number(body.followUpId))
    if (!followUp) throw createError({ statusCode: 404, statusMessage: 'Follow-up not found' })
    let threadId = body.threadId ? Number(body.threadId) : null
    if (body.status === 'thread') {
      if (threadId) {
        db.addThreadDevelopment(threadId, sessionId, followUp.content)
      } else {
        threadId = db.createThread({
          title: followUp.content,
          sourceSessionId: sessionId,
        }).id
      }
    }
    return db.updateFollowUp(followUp.id, {
      status: body.status,
      threadId,
      resolutionNote: typeof body.resolutionNote === 'string' ? body.resolutionNote : null,
    })
  }

  if (action === 'countdown-create') {
    if (!COUNTDOWN_TYPES.includes(body.type)) {
      throw createError({ statusCode: 400, statusMessage: 'Invalid countdown type' })
    }
    if (!['session', 'campaign', 'scene'].includes(body.scope)) {
      throw createError({ statusCode: 400, statusMessage: 'Invalid countdown scope' })
    }
    const activeScene = db.getActiveSceneSlug(sessionId)
    if (body.scope === 'scene' && !activeScene) {
      throw createError({ statusCode: 400, statusMessage: 'A scene-scoped countdown requires an active scene' })
    }
    return db.createCountdown(sessionId, {
      label: requireText(body.label, 'label'),
      type: body.type,
      scope: body.scope,
      current: body.current,
      max: Math.max(1, Number(body.max) || 4),
      sceneSlug: activeScene,
      createFollowUp: Boolean(body.createFollowUp),
    })
  }

  if (action === 'countdown-tick') {
    const before = db.getCountdown(Number(body.countdownId))
    if (!before) throw createError({ statusCode: 404, statusMessage: 'Countdown not found' })
    const result = db.tickCountdown(before.id, Number(body.amount) || 1)
    if (!result.completed && result.countdown.current === before.current) return result.countdown
    db.addTimelineEvent(sessionId, {
      eventType: result.completed ? 'countdown_completed' : 'countdown_tick',
      content: result.completed
        ? `${result.countdown.label} completed`
        : `${result.countdown.label} ticked down: ${before.current} → ${result.countdown.current}`,
      sceneSlug: db.getActiveSceneSlug(sessionId),
      metadata: { countdownId: before.id },
    })
    if (result.completed && result.countdown.createFollowUp) {
      db.createFollowUp(sessionId, {
        kind: 'consequence',
        content: `Resolve completed countdown: ${result.countdown.label}`,
        sceneSlug: db.getActiveSceneSlug(sessionId),
      })
    }
    return result.countdown
  }

  if (action === 'countdown-reset') {
    const before = db.getCountdown(Number(body.countdownId))
    if (!before) throw createError({ statusCode: 404, statusMessage: 'Countdown not found' })
    const countdown = db.resetCountdown(before.id)
    if (before.current !== countdown.current) {
      db.addTimelineEvent(sessionId, {
        eventType: 'countdown_reset',
        content: `${countdown.label} reset: ${before.current} → ${countdown.current}/${countdown.max}`,
        sceneSlug: db.getActiveSceneSlug(sessionId),
      })
    }
    return countdown
  }

  if (action === 'countdown-visibility') {
    const tableVisibility = body.tableVisibility
    if (!TABLE_VISIBILITIES.includes(tableVisibility as never)) {
      throw createError({ statusCode: 400, statusMessage: 'Invalid table visibility' })
    }
    const countdown = db.getCountdown(Number(body.countdownId))
    if (!countdown) throw createError({ statusCode: 404, statusMessage: 'Countdown not found' })
    return db.updateCountdown(countdown.id, { tableVisibility: tableVisibility as (typeof TABLE_VISIBILITIES)[number] })
  }

  if (action === 'countdown-delete') {
    db.deleteCountdown(Number(body.countdownId))
    return { success: true }
  }

  if (action === 'watch-create') {
    if (!['reminder', 'entity', 'thread'].includes(body.kind)) {
      throw createError({ statusCode: 400, statusMessage: 'Invalid watch item kind' })
    }
    return db.createWatchItem({
      sourceSessionId: sessionId,
      kind: body.kind,
      label: requireText(body.label, 'label'),
      entityType: body.entityType ?? null,
      entitySlug: body.entitySlug ?? null,
      threadId: body.threadId ? Number(body.threadId) : null,
    })
  }

  if (action === 'watch-resolve') {
    db.resolveWatchItem(Number(body.watchItemId))
    return { success: true }
  }

  if (action === 'reference-pull') {
    if (!ENCOUNTER_ENTITY_TYPES.includes(body.entityType)) {
      throw createError({ statusCode: 400, statusMessage: 'Invalid encounter entity type' })
    }
    return { references: await pullEncounterReference(db, vault, sessionId, body.entityType, requireText(body.entitySlug, 'entitySlug'), body.count === undefined ? 1 : body.count, body.source === 'npc' ? 'npc' : 'adversary') }
  }

  if (action === 'scene-references-pull') {
    return { references: await pullSceneReferences(db, vault, sessionId, requireText(body.sceneSlug, 'sceneSlug')) }
  }

  if (action === 'reference-create') {
    if (!['adversary', 'environment'].includes(body.referenceType)) {
      throw createError({ statusCode: 400, statusMessage: 'Invalid reference type' })
    }
    return db.createSessionReference(sessionId, {
      referenceType: body.referenceType,
      label: requireText(body.label, 'label'),
      details: typeof body.details === 'string' && body.details.trim() ? body.details.trim() : null,
      maxHp: body.maxHp,
      maxStress: body.maxStress,
      armorSlots: body.armorSlots,
      evasion: body.evasion,
      thresholdMajor: body.thresholdMajor,
      thresholdSevere: body.thresholdSevere,
    })
  }

  if (action === 'reference-delete') {
    db.deleteSessionReference(Number(body.referenceId))
    return { success: true }
  }

  if (action === 'damage') {
    const combatant = db.getCombatant(Number(body.combatantId))
    if (!combatant || combatant.sessionId !== sessionId) {
      throw createError({ statusCode: 404, statusMessage: 'Combatant not found' })
    }
    if (body.tier !== undefined && !['minor', 'major', 'severe'].includes(body.tier)) {
      throw createError({ statusCode: 400, statusMessage: 'Invalid damage tier' })
    }
    const resolution = resolveDaggerheartDamage({
      damage: Number(body.damage) || 0,
      thresholdMajor: combatant.thresholdMajor,
      thresholdSevere: combatant.thresholdSevere,
      tier: body.tier,
      useArmor: Boolean(body.useArmor),
      armorAvailable: combatant.isPlayer || combatant.armorSlotsUsed < combatant.armorSlots,
      stressDamage: combatant.isPlayer ? 0 : Number(body.stressDamage) || 0,
      currentStress: combatant.currentStress,
      maxStress: combatant.maxStress,
    })
    const currentHp = Math.max(0, combatant.currentHp - resolution.hpLoss)
    const currentStress = combatant.isPlayer ? combatant.currentStress : Math.min(combatant.maxStress, combatant.currentStress + resolution.stressApplied)
    const armorSlotsUsed = combatant.armorSlotsUsed + (!combatant.isPlayer && resolution.armorUsed ? 1 : 0)
    const conditions = combatant.isPlayer ? combatant.conditions : syncStressVulnerableCondition(combatant.conditions, currentStress, combatant.maxStress)
    db.updateCombatant(combatant.id, { currentHp, ...(!combatant.isPlayer ? { currentStress, armorSlotsUsed, conditions } : {}) })
    const updatedCombatant = db.getCombatant(combatant.id)!
    await persistPcCombatant(vault, updatedCombatant, { hpAndConditionsOnly: combatant.isPlayer })
    const parts = [`${combatant.name}: ${resolution.tier} damage`]
    if (resolution.hpLoss) parts.push(`HP ${combatant.currentHp} → ${currentHp}`)
    if (resolution.stressApplied) parts.push(`Stress ${combatant.currentStress} → ${currentStress}`)
    if (resolution.armorUsed) parts.push('Armor used')
    if (resolution.stressOverflow) parts.push(`${resolution.stressOverflow} Stress overflow → 1 HP`)
    db.addTimelineEvent(sessionId, {
      eventType: currentHp === 0 ? 'combatant_down' : 'damage',
      content: parts.join(' · '),
      entityRef: combatant.pcSlug ?? undefined,
      sceneSlug: db.getActiveSceneSlug(sessionId),
      metadata: { ...resolution },
    })
    return { combatant: updatedCombatant, resolution }
  }

  if (action === 'death-move') {
    const combatant = db.getCombatant(Number(body.combatantId))
    if (!combatant || combatant.sessionId !== sessionId) {
      throw createError({ statusCode: 404, statusMessage: 'Combatant not found' })
    }
    const move = body.move as DeathMoveType
    if (!['blaze_of_glory', 'avoid_death', 'risk_it_all'].includes(move)) {
      throw createError({ statusCode: 400, statusMessage: 'Invalid death move' })
    }
    if (move === 'risk_it_all' && !String(body.outcome ?? '').trim()) {
      throw createError({ statusCode: 400, statusMessage: 'Risk It All requires an entered outcome' })
    }
    const record = db.recordDeathMove(sessionId, {
      combatantId: combatant.id,
      combatantName: combatant.name,
      move,
      outcome: body.outcome?.trim() || null,
      scar: body.scar?.trim() || null,
      retired: Boolean(body.retired),
    })
    const label = move.split('_').map((part: string) => part[0].toUpperCase() + part.slice(1)).join(' ')
    db.addTimelineEvent(sessionId, {
      eventType: 'death_move',
      content: [
        `${combatant.name}: ${label}`,
        record.outcome,
        record.scar ? `Scar: ${record.scar}` : null,
        record.retired ? 'Retired' : null,
      ].filter(Boolean).join(' · '),
      entityRef: combatant.pcSlug ?? undefined,
      sceneSlug: db.getActiveSceneSlug(sessionId),
    })
    return record
  }

  if (action === 'rest') {
    const kind = body.kind === 'long' ? 'Long rest' : 'Short rest'
    const changes: string[] = []
    const recoveries = Array.isArray(body.recoveries)
      ? body.recoveries
      : body.combatantId
        ? [{
            combatantId: body.combatantId,
            hpRecovery: body.hpRecovery,
            stressRecovery: body.stressRecovery,
            armorRepair: body.armorRepair,
          }]
        : []
    for (const recovery of recoveries) {
      const combatant = db.getCombatant(Number(recovery.combatantId))
      if (!combatant || combatant.sessionId !== sessionId) {
        throw createError({ statusCode: 404, statusMessage: 'Combatant not found' })
      }
      const hpRecovery = Math.max(0, Math.trunc(Number(recovery.hpRecovery) || 0))
      const stressRecovery = Math.max(0, Math.trunc(Number(recovery.stressRecovery) || 0))
      const armorRepair = Math.max(0, Math.trunc(Number(recovery.armorRepair) || 0))
      const hpOnly = combatant.isPlayer && recovery.stressRecovery === undefined && recovery.armorRepair === undefined
      const currentHp = Math.min(combatant.maxHp, combatant.currentHp + hpRecovery)
      const currentStress = Math.max(0, combatant.currentStress - stressRecovery)
      const armorSlotsUsed = Math.max(0, combatant.armorSlotsUsed - armorRepair)
      const conditions = hpOnly ? combatant.conditions : syncStressVulnerableCondition(combatant.conditions, currentStress, combatant.maxStress)
      db.updateCombatant(combatant.id, { currentHp, ...(!hpOnly ? { currentStress, armorSlotsUsed, conditions } : {}) })
      await persistPcCombatant(vault, db.getCombatant(combatant.id)!, { hpAndConditionsOnly: hpOnly })
      if (currentHp !== combatant.currentHp) changes.push(`${combatant.name} HP ${combatant.currentHp} → ${currentHp}`)
      if (currentStress !== combatant.currentStress) changes.push(`Stress ${combatant.currentStress} → ${currentStress}`)
      if (armorSlotsUsed !== combatant.armorSlotsUsed) changes.push(`Armor repaired ${combatant.armorSlotsUsed - armorSlotsUsed}`)
    }
    const fearGain = clampInt(body.fearGain, 0, 12)
    if (fearGain) {
      db.ensureCombatState(sessionId)
      const state = db.getCombatState(sessionId)!
      const nextFear = Math.min(12, state.fear + fearGain)
      db.updateFearHope(sessionId, { fear: nextFear })
      changes.push(`Fear ${state.fear} → ${nextFear}`)
    }
    for (const countdownId of Array.isArray(body.countdownIds) ? body.countdownIds : []) {
      const countdown = db.getCountdown(Number(countdownId))
      if (countdown) {
        const ticked = db.tickCountdown(countdown.id, 1)
        if (countdown.current !== ticked.countdown.current || ticked.completed) {
          changes.push(`${countdown.label} ${countdown.current} → ${ticked.countdown.current}`)
        }
        if (ticked.completed && ticked.countdown.createFollowUp) {
          db.createFollowUp(sessionId, {
            kind: 'consequence',
            content: `Resolve completed countdown: ${ticked.countdown.label}`,
            sceneSlug: db.getActiveSceneSlug(sessionId),
          })
        }
      }
    }
    const notes = [body.moves, body.projectNotes].filter((v: unknown) => typeof v === 'string' && v.trim()).map((v: string) => v.trim())
    const timeline = db.addTimelineEvent(sessionId, {
      eventType: 'rest',
      content: [`${kind} completed`, ...changes, ...notes].join(' · '),
      sceneSlug: db.getActiveSceneSlug(sessionId),
      metadata: { kind: body.kind, fearGain },
    })
    return { timeline, state: db.getCombatState(sessionId) }
  }

  throw createError({ statusCode: 400, statusMessage: 'Unknown assist action' })
})
