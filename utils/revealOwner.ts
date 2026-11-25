import { artOwnerType, type ArtOwnerType } from './artOwner'

export type RevealOwnerType = ArtOwnerType
export interface RevealOwner { ownerType: RevealOwnerType; ownerRef: string }

/** Which art a combatant shows: PCs use their pc_token, NPC sources their npc_token, everything else its adversary_token, keyed by entity slug. */
export function revealOwner(c: { isPlayer: boolean; sourceSlug: string | null; pcSlug: string | null; sourceType?: 'adversary' | 'npc' }): RevealOwner | null {
  const ownerRef = c.sourceSlug ?? (c.isPlayer ? c.pcSlug : null)
  return ownerRef ? { ownerType: artOwnerType(c.isPlayer ? 'pc' : c.sourceType === 'npc' ? 'npc' : 'adversary')!, ownerRef } : null
}
