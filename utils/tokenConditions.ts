export type ConditionMark = { key: 'restrained' | 'vulnerable' | 'other'; label: string }

/** How a token shows its conditions: Hidden fades the token, the others become small badges. */
export function tokenConditions(conditions: string | string[]): { hidden: boolean; marks: ConditionMark[] } {
  const list = (Array.isArray(conditions) ? conditions : conditions.split(',')).map(c => c.trim()).filter(Boolean)
  const marks = list
    .filter(c => c.toLowerCase() !== 'hidden')
    .map(label => {
      const lower = label.toLowerCase()
      return { key: lower === 'restrained' || lower === 'vulnerable' ? lower : 'other', label } as ConditionMark
    })
  return { hidden: list.some(c => c.toLowerCase() === 'hidden'), marks }
}
