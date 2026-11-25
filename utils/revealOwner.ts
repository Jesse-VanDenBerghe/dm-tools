export type RevealOwnerType = 'adversary_token' | 'pc_token' | 'npc_token'
export interface RevealOwner { ownerType: RevealOwnerType; ownerRef: string }

/** Which art a combatant shows: PCs use their pc_token, NPC sources their npc_token, everything else its adversary_token, keyed by entity slug. */
export function revealOwner(c: { isPlayer: boolean; sourceSlug: string | null; pcSlug: string | null; sourceType?: 'adversary' | 'npc' }): RevealOwner | null {
  const ownerRef = c.sourceSlug ?? (c.isPlayer ? c.pcSlug : null)
  return ownerRef ? { ownerType: c.isPlayer ? 'pc_token' : c.sourceType === 'npc' ? 'npc_token' : 'adversary_token', ownerRef } : null
}
