import type { Combatant } from '~/server/utils/db'
import type { VaultService } from '~/server/utils/vault'

export type PcCombatantField = 'currentHp' | 'conditions' | 'currentStress' | 'armorSlotsUsed' | 'currentHope'

const PC_STATE_FIELDS: Record<PcCombatantField, string> = {
  currentHp: 'current_hp',
  conditions: 'conditions',
  currentStress: 'current_stress',
  armorSlotsUsed: 'armor_slots_used',
  currentHope: 'current_hope',
}

export async function persistPcCombatant(vault: VaultService, combatant: Combatant, options: { hpAndConditionsOnly?: boolean; fields?: PcCombatantField[] } = {}): Promise<void> {
  if (!combatant.pcSlug) return
  const fields = options.fields ?? (options.hpAndConditionsOnly
    ? ['currentHp', 'conditions'] as const
    : Object.keys(PC_STATE_FIELDS) as PcCombatantField[])
  if (!fields.length) return
  const pc = await vault.readEntity('pc', combatant.pcSlug)
  await vault.writeEntity('pc', combatant.pcSlug, {
    ...pc.data,
    ...Object.fromEntries(fields.map(field => [PC_STATE_FIELDS[field], combatant[field]])),
  }, pc.body)
}
