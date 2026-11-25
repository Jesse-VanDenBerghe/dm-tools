import type { DamageResolution } from '~/types/daggerheart'

export function clampInt(value: unknown, min: number, max: number): number {
  const parsed = Number(value)
  if (!Number.isFinite(parsed)) return min
  return Math.max(min, Math.min(max, Math.trunc(parsed)))
}

export function syncStressVulnerableCondition(conditions: string, currentStress: number, maxStress: number): string {
  const current = conditions.split(',').map(condition => condition.trim()).filter(Boolean)
  const withoutVulnerable = current.filter(condition => condition !== 'Vulnerable')
  if (maxStress > 0 && currentStress >= maxStress) withoutVulnerable.push('Vulnerable')
  return withoutVulnerable.join(',')
}

export function resolveDaggerheartDamage(input: {
  damage: number
  thresholdMajor: number
  thresholdSevere: number
  tier?: Exclude<DamageResolution['tier'], 'none'>
  useArmor?: boolean
  armorAvailable?: boolean
  stressDamage?: number
  currentStress?: number
  maxStress?: number
}): DamageResolution {
  const damage = Math.max(0, Number(input.damage) || 0)
  const major = Math.max(0, Number(input.thresholdMajor) || 0)
  const severe = Math.max(major, Number(input.thresholdSevere) || 0)

  let tier: DamageResolution['tier'] = 'none'
  let hpLoss = 0
  if (input.tier) {
    tier = input.tier
    hpLoss = input.tier === 'severe' ? 3 : input.tier === 'major' ? 2 : 1
  } else if (damage > 0) {
    if (severe > 0 && damage >= severe) {
      tier = 'severe'
      hpLoss = 3
    } else if (major > 0 && damage >= major) {
      tier = 'major'
      hpLoss = 2
    } else {
      tier = 'minor'
      hpLoss = 1
    }
  }

  const armorUsed = Boolean(input.useArmor && input.armorAvailable && hpLoss > 0)
  if (armorUsed) hpLoss = Math.max(0, hpLoss - 1)

  const stressDamage = Math.max(0, Math.trunc(Number(input.stressDamage) || 0))
  const currentStress = Math.max(0, Math.trunc(Number(input.currentStress) || 0))
  const maxStress = Math.max(0, Math.trunc(Number(input.maxStress) || 0))
  const stressCapacity = Math.max(0, maxStress - currentStress)
  const stressApplied = Math.min(stressDamage, stressCapacity)
  const stressOverflow = Math.max(0, stressDamage - stressApplied)

  return {
    tier,
    hpLoss: hpLoss + (stressOverflow > 0 ? 1 : 0),
    stressApplied,
    stressOverflow,
    armorUsed,
  }
}
