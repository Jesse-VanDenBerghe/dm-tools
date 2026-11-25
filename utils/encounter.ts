import type { EncounterEntityType, SceneEncounterAttachments } from '~/types/daggerheart'
import { validateNpcStatBlock } from '~/server/utils/encounterValidation'

export function isEncounterEntityType(type: string | null | undefined): type is EncounterEntityType {
  return type === 'adversary' || type === 'environment'
}

export const ENCOUNTER_STAT_FIELDS = new Set([
  'tier', 'role', 'environmentType', 'difficulty', 'maxHp', 'maxStress',
  'thresholdMajor', 'thresholdSevere', 'attackModifier', 'attackName', 'attackRange',
  'attackDamage', 'attackDamageType', 'motivesTactics', 'experiences',
  'impulses', 'potentialAdversaries',
])

/** Frontmatter keys of an NPC stat block that are not part of the story note (hidden from the metadata bar). */
export const NPC_STAT_FIELDS = new Set([...ENCOUNTER_STAT_FIELDS, 'combatRole', 'attackFearCost', 'actions'])

/** The NPC's stat block as adversary data (`combatRole` becomes `role`), or null when it is not a valid adversary. */
export function npcStatBlock(data: Record<string, unknown>): Record<string, unknown> | null {
  try { return validateNpcStatBlock(data) } catch { return null }
}

export type SceneEncounterLinks = Required<SceneEncounterAttachments>

export function readSceneEncounterLinks(data: Record<string, unknown>): SceneEncounterLinks {
  const adversaries = data.adversaries ?? []
  const environments = data.environments ?? []
  if (!Array.isArray(adversaries) || !Array.isArray(environments)) {
    throw new Error('Scene adversaries and environments must be lists. Correct the scene frontmatter before editing its encounter.')
  }
  const parsed: SceneEncounterLinks = { adversaries: [], environments: [] }
  for (const entry of adversaries) {
    if (!entry || typeof entry !== 'object' || typeof entry.slug !== 'string' || !entry.slug.trim()
      || !Number.isInteger(entry.count) || entry.count < 1 || entry.count > 100) {
      throw new Error('Each scene adversary needs a slug and a count from 1 to 100.')
    }
    if (entry.type !== undefined && entry.type !== 'npc') throw new Error('A scene adversary type can only be npc.')
    parsed.adversaries.push({ slug: entry.slug, count: entry.count, ...(entry.type ? { type: 'npc' as const } : {}) })
  }
  for (const slug of environments) {
    if (typeof slug !== 'string' || !slug.trim()) {
      throw new Error('Each scene environment needs a nonempty slug.')
    }
    parsed.environments.push(slug)
  }
  return parsed
}
