import { ENCOUNTER_ACTION_TYPES, type EncounterAction } from '~/types/encounterActions'

function invalid(field: string): never {
  throw new Error(`Invalid encounter action: ${field}`)
}

function damageExpression(value: string): void {
  const compact = value.replace(/\s+/g, '')
  if (value.length > 256 || !/^(?:(?:[1-9]\d*)?d[1-9]\d*|\d+)(?:[+-](?:(?:[1-9]\d*)?d[1-9]\d*|\d+))*$/i.test(compact)) invalid('damage expression')
  let dice = 0
  for (const term of compact.match(/[+-]?[^+-]+/g)!) {
    const token = term.replace(/^[+-]/, '')
    if (/d/i.test(token)) {
      const [count, sides] = token.toLowerCase().split('d')
      dice += Number(count || 1)
      if (dice > 100 || Number(sides) > 1000) invalid('damage dice bounds')
    } else if (!Number.isSafeInteger(Number(token)) || Number(token) > 1000000) {
      invalid('damage constant bounds')
    }
  }
}

/** Normalizes saved actions without converting invalid library data into missing actions. */
export function readEncounterActions(data: Record<string, unknown>): EncounterAction[] {
  if (data.actions === undefined) return []
  if (!Array.isArray(data.actions) || data.actions.length > 100) invalid('actions array')
  const ids = new Set<string>()
  return data.actions.map((entry: unknown) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) invalid('action object')
    const action = entry as Record<string, unknown>
    const text = (field: string, max: number, nonempty = false): string => {
      const value = action[field]
      if (typeof value !== 'string' || value.length > max || (nonempty && !value.trim())) invalid(field)
      return value
    }
    const id = text('id', 100, true)
    if (!/^[a-z0-9][a-z0-9_-]*$/.test(id) || id === 'standard' || ids.has(id)) invalid('unique safe id (standard is reserved)')
    ids.add(id)
    const type = action.type as EncounterAction['type']
    if (!ENCOUNTER_ACTION_TYPES.includes(type)) invalid('type')
    const fearCost = action.fearCost === undefined ? 1 : action.fearCost
    if (typeof fearCost !== 'number' || !Number.isInteger(fearCost) || fearCost < 0 || fearCost > 12) invalid('fearCost (0-12)')
    const normalized: EncounterAction = { id, type, name: text('name', 200, true), fearCost, description: text('description', 20000), trigger: text('trigger', 2000) }
    if (action.modifier !== undefined || type === 'attack') {
      if (typeof action.modifier !== 'number' || !Number.isInteger(action.modifier) || Math.abs(action.modifier) > 100) invalid('modifier (-100 to 100)')
      normalized.modifier = action.modifier
    }
    if (action.damage !== undefined || type === 'attack') {
      normalized.damage = text('damage', 256, true)
      damageExpression(normalized.damage)
    }
    if (action.damageType !== undefined || type === 'attack') {
      if (action.damageType !== 'physical' && action.damageType !== 'magic') invalid('damageType')
      normalized.damageType = action.damageType
    }
    if (action.range !== undefined) normalized.range = text('range', 200)
    return normalized
  })
}
