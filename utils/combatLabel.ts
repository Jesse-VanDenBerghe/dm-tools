// Duplicate names get a 1-based suffix in list order: "Goblin 1", "Goblin 2".
export function combatantLabel(c: { id: number; name: string }, all: { id: number; name: string }[]): string {
  const matching = all.filter(other => other.name === c.name)
  return matching.length > 1 ? `${c.name} ${matching.findIndex(other => other.id === c.id) + 1}` : c.name
}
