import type { Combatant, Database } from '~/server/utils/db'
import { combatantLabel } from '~/utils/combatLabel'
import { isDown } from '~/utils/combatTarget'

export interface TableToken {
  id: number
  label: string
  side: 'pc' | 'adversary'
  x: number
  y: number
  down: boolean
}

// Player-safe: position, name and defeated flag only, never HP or Stress.
export function tableTokens(combatants: Combatant[]): TableToken[] {
  return combatants.flatMap(c => c.mapX === null || c.mapY === null ? [] : [{
    id: c.id,
    label: combatantLabel(c, combatants),
    side: c.isPlayer ? 'pc' as const : 'adversary' as const,
    x: c.mapX,
    y: c.mapY,
    down: isDown(c),
  }])
}

// Only during combat on a scene that has a combat image; otherwise the table shows its normal atmosphere image.
export function tableMap(db: Database, sessionId: number): { image: string; tokens: TableToken[] } | null {
  const sceneSlug = db.getActiveSceneSlug(sessionId)
  const file = db.getCombatState(sessionId)?.active && sceneSlug ? db.getTableImage('scene_combat', sceneSlug) : null
  return file ? { image: `/api/table/images/${file}`, tokens: tableTokens(db.getCombatants(sessionId)) } : null
}

// Body of PUT .../position: both finite numbers (clamped later), or both null to clear. Anything else is an error.
export function parsePositionBody(body: unknown): { ok: true; x: number | null; y: number | null } | { ok: false } {
  const { x, y } = (body ?? {}) as { x?: unknown; y?: unknown }
  if (x === null && y === null) return { ok: true, x: null, y: null }
  if (typeof x === 'number' && typeof y === 'number' && Number.isFinite(x) && Number.isFinite(y)) return { ok: true, x, y }
  return { ok: false }
}
