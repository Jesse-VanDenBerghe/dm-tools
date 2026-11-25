import { createError } from 'h3'
import { ADVERSARY_ROLES, ATTACK_RANGES, ENVIRONMENT_TYPES } from '~/types/daggerheart'
import type { VaultService } from './vault'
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

export async function readEncounterTemplate(vault: VaultService, type: 'adversary' | 'environment', slug: string) {
  let entity
  try {
    entity = await vault.readEntity(type, slug)
  } catch {
    throw createError({ statusCode: 404, statusMessage: `Encounter template not found: ${type}/${slug}` })
  }
  const data: Record<string, unknown> = { ...entity.data, slug: entity.slug }
  validateEncounterTemplate(type, data)
  return { ...entity, data }
}

export async function validateSceneAttachments(vault: VaultService, data: Record<string, unknown>): Promise<void> {
  if (data.adversaries !== undefined) {
    if (!Array.isArray(data.adversaries)) invalid('adversaries')
    for (const attachment of data.adversaries) {
      if (!attachment || typeof attachment !== 'object' || typeof attachment.slug !== 'string' || !attachment.slug.trim()) invalid('adversaries.slug')
      validateEncounterCount(attachment.count)
      await readEncounterTemplate(vault, 'adversary', attachment.slug)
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
