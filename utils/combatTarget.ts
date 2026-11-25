type Side = { id: number; isPlayer: boolean; currentHp: number }

// Defeated: the one definition used by the DM map, the table tokens and targeting.
export const isDown = (c: { currentHp: number }): boolean => c.currentHp <= 0

// An attack needs two different, standing combatants on opposite sides.
export function canTarget(attacker: Side | undefined | null, target: Side): boolean {
  return !!attacker && !isDown(attacker) && attacker.id !== target.id && attacker.isPlayer !== target.isPlayer && !isDown(target)
}
