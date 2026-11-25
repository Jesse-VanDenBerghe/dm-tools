import type { EncounterEntityType, SceneEncounterAttachments } from '~/types/daggerheart'

export function isEncounterEntityType(type: string | null | undefined): type is EncounterEntityType {
  return type === 'adversary' || type === 'environment'
}

export const ENCOUNTER_STAT_FIELDS = new Set([
  'tier', 'role', 'environmentType', 'difficulty', 'maxHp', 'maxStress',
  'thresholdMajor', 'thresholdSevere', 'attackModifier', 'attackName', 'attackRange',
  'attackDamage', 'attackDamageType', 'motivesTactics', 'experiences',
  'impulses', 'potentialAdversaries',
])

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
    parsed.adversaries.push({ slug: entry.slug, count: entry.count })
  }
  for (const slug of environments) {
    if (typeof slug !== 'string' || !slug.trim()) {
      throw new Error('Each scene environment needs a nonempty slug.')
    }
    parsed.environments.push(slug)
  }
  return parsed
}
