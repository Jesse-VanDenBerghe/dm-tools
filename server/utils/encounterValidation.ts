import { createError } from 'h3'
import { ADVERSARY_ROLES, ATTACK_RANGES, ENVIRONMENT_TYPES } from '~/types/daggerheart'
import type { VaultService } from './vault'
import { NPC_STAT_FIELDS } from '~/utils/encounter'
import { readEncounterActions } from '~/utils/encounterActions'

function invalid(field: string): never {
  throw createError({ statusCode: 400, statusMessage: `Invalid encounter field: ${field}` })
}

export function validateEncounterCount(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 100) invalid('count (1-100)')
  return value
}

export function validateEncounterTemplate(type: string, data: Record<string, unknown>): void {
  if (type !== 'adversary' && type !== 'environment') return
  if (data.actions !== undefined) {
    try { data.actions = readEncounterActions(data) } catch (error) {
      throw createError({ statusCode: 400, statusMessage: error instanceof Error ? error.message : 'Invalid encounter actions' })
    }
  }
  const text = (field: string, allowEmpty = false) => {
    if (typeof data[field] !== 'string' || (!allowEmpty && !(data[field] as string).trim())) invalid(field)
  }
  const integer = (field: string, min: number, max = 1000) => {
    const value = data[field]
    if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) invalid(field)
  }
  const choice = (field: string, values: readonly string[]) => {
    if (typeof data[field] !== 'string' || !values.includes(data[field] as string)) invalid(field)
  }
  text('name')
  text('slug')
  integer('tier', 1, 4)
  integer('difficulty', 0)
  if (data.status !== undefined) text('status', true)
  if (data.tags !== undefined && (!Array.isArray(data.tags) || data.tags.some(tag => typeof tag !== 'string'))) invalid('tags')
  if (type === 'environment') {
    choice('environmentType', ENVIRONMENT_TYPES)
    text('impulses', true)
    text('potentialAdversaries', true)
    return
  }
  if (data.attackFearCost === undefined) data.attackFearCost = 1
  integer('attackFearCost', 0, 12)
  choice('role', ADVERSARY_ROLES)
  integer('maxHp', 0)
  integer('maxStress', 0)
  integer('thresholdMajor', 0)
  integer('thresholdSevere', data.thresholdMajor as number)
  integer('attackModifier', -100, 100)
  text('attackName', true)
  choice('attackRange', ATTACK_RANGES)
  text('attackDamage', true)
  const damage = (data.attackDamage as string).trim()
  if (damage && !/^(?:(?:[1-9]\d*)?d[1-9]\d*|\d+)(?:\s*[+-]\s*(?:(?:[1-9]\d*)?d[1-9]\d*|\d+))*$/i.test(damage)) invalid('attackDamage (damage expression)')
  choice('attackDamageType', ['physical', 'magic'])
  text('motivesTactics', true)
  text('experiences', true)
}

/** An NPC note's stat block as adversary data (`combatRole` becomes `role`); throws unless it is a valid adversary. */
export function validateNpcStatBlock(data: Record<string, unknown>): Record<string, unknown> {
  // Only stat keys: story fields (status, disposition, ...) must not leak into snapshots. Cycle with utils/encounter is safe: used at call time only.
  const adversary: Record<string, unknown> = { name: data.name, slug: data.slug }
  for (const key of NPC_STAT_FIELDS) if (key !== 'role' && key !== 'combatRole' && data[key] !== undefined) adversary[key] = data[key]
  adversary.role = data.combatRole
  validateEncounterTemplate('adversary', adversary)
  return adversary
}

export async function readEncounterTemplate(vault: VaultService, type: 'adversary' | 'environment' | 'npc', slug: string) {
  let entity
  try {
    entity = await vault.readEntity(type, slug)
  } catch {
    throw createError({ statusCode: 404, statusMessage: `Encounter template not found: ${type}/${slug}` })
  }
  const source: Record<string, unknown> = { ...entity.data, slug: entity.slug }
  if (type === 'npc') return { ...entity, data: validateNpcStatBlock(source) }
  validateEncounterTemplate(type, source)
  return { ...entity, data: source }
}

/**
 * Checks a proposal's stat block before the DM reviews it, so Quill hears about mistakes right away.
 * Same rule as the vault write: adversaries/environments always; NPCs only when a stat field changes.
 */
export async function validateStatBlockChanges(vault: VaultService, type: string, slug: string, changes: Array<{ field: string; new: unknown }>): Promise<void> {
  if (type !== 'adversary' && type !== 'environment' && type !== 'npc') return
  const fields = changes.filter(c => c.field !== 'body')
  if (type === 'npc' && !fields.some(c => c.field !== 'role' && NPC_STAT_FIELDS.has(c.field))) return
  let data: Record<string, unknown> = {}
  try { data = { ...(await vault.readEntity(type, slug)).data } } catch { /* new entity */ }
  for (const c of fields) data[c.field] = c.new
  data.slug = slug
  if (type === 'npc') validateNpcStatBlock(data)
  else validateEncounterTemplate(type, data)
}

export async function validateSceneAttachments(vault: VaultService, data: Record<string, unknown>): Promise<void> {
  if (data.adversaries !== undefined) {
    if (!Array.isArray(data.adversaries)) invalid('adversaries')
    for (const attachment of data.adversaries) {
      if (!attachment || typeof attachment !== 'object' || typeof attachment.slug !== 'string' || !attachment.slug.trim()) invalid('adversaries.slug')
      validateEncounterCount(attachment.count)
      if (attachment.type !== undefined && attachment.type !== 'npc') invalid('adversaries.type')
      await readEncounterTemplate(vault, attachment.type ?? 'adversary', attachment.slug)
    }
  }
  if (data.environments !== undefined) {
    if (!Array.isArray(data.environments)) invalid('environments')
    for (const slug of data.environments) {
      if (typeof slug !== 'string' || !slug.trim()) invalid('environments.slug')
      await readEncounterTemplate(vault, 'environment', slug)
    }
  }
}
