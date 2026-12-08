import { type ArtOwnerType, artOwnerType } from '~/utils/artOwner'
import { tokenOwnerType } from '~/server/utils/tableImages'
import type { Combatant, Database, SessionMapToken, TokenCrop, TableImageOwnerType } from '~/server/utils/db'
import { combatantLabel } from '~/utils/combatLabel'
import { isDown } from '~/utils/combatTarget'

export interface TableToken {
  id: number
  label: string
  side: 'pc' | 'adversary' | 'npc'
  x: number
  y: number
  down: boolean
  image: TokenImage | null
  /** shown on the TV token (Hidden fades it; others are badges) */
  conditions: string[]
}

export interface TokenImage { url: string; crop: TokenCrop | null }

// The entity's token picture: adversary_token for adversaries, npc_token for NPC sources, pc_token for players. Older PCs have only pcSlug.
export function tokenImage(db: Database, c: Combatant): TokenImage | null {
  const slug = c.sourceSlug ?? (c.isPlayer ? c.pcSlug : null)
  if (!slug) return null
  const type: TableImageOwnerType = artOwnerType(c.isPlayer ? 'pc' : c.sourceType === 'npc' ? 'npc' : 'adversary')!
  const file = db.getTableImage(type, slug)
  return file ? { url: `/api/table/images/${file}`, crop: db.getTableImageCrop(type, slug) } : null
}

export function tokenImages(db: Database, combatants: Combatant[]): Record<number, TokenImage> {
  const out: Record<number, TokenImage> = {}
  for (const c of combatants) { const image = tokenImage(db, c); if (image) out[c.id] = image }
  return out
}

export function mapTokenImage(db: Database, token: SessionMapToken): TokenImage | null {
  const file = db.getTableImage('npc_token', token.entitySlug)
  return file ? { url: `/api/table/images/${file}`, crop: db.getTableImageCrop('npc_token', token.entitySlug) } : null
}

export function mapTokenImages(db: Database, tokens: SessionMapToken[]): Record<number, TokenImage> {
  const out: Record<number, TokenImage> = {}
  for (const t of tokens) { const image = mapTokenImage(db, t); if (image) out[t.id] = image }
  return out
}

// Player-safe: position, name, defeated flag and picture only, never HP or Stress.
export function tableTokens(db: Database, combatants: Combatant[], mapTokens: SessionMapToken[] = []): TableToken[] {
  const combatantRows: TableToken[] = combatants.flatMap(c => c.mapX === null || c.mapY === null ? [] : [{
    id: c.id,
    label: combatantLabel(c, combatants),
    side: c.isPlayer ? 'pc' as const : 'adversary' as const,
    x: c.mapX,
    y: c.mapY,
    down: isDown(c),
    image: tokenImage(db, c),
    conditions: c.conditions.split(',').map(v => v.trim()).filter(Boolean),
  }])
  const npcNames = mapTokens.map(m => ({ id: m.id, name: m.label }))
  const npcRows: TableToken[] = mapTokens.flatMap(t => t.mapX === null || t.mapY === null ? [] : [{
    id: -t.id,
    label: combatantLabel({ id: t.id, name: t.label }, npcNames),
    side: 'npc' as const,
    x: t.mapX,
    y: t.mapY,
    down: false,
    image: mapTokenImage(db, t),
    conditions: [],
  }])
  return [...combatantRows, ...npcRows]
}

// Only during combat on a scene that has a combat image; otherwise the table shows its normal atmosphere image.
export function tableMap(db: Database, sessionId: number): { image: string; tokens: TableToken[] } | null {
  const sceneSlug = db.getActiveSceneSlug(sessionId)
  const file = db.getCombatState(sessionId)?.active && sceneSlug ? db.getTableImage('scene_combat', sceneSlug) : null
  return file ? { image: `/api/table/images/${file}`, tokens: tableTokens(db, db.getCombatants(sessionId), db.listMapTokens(sessionId)) } : null
}

// Body of PUT .../position: both finite numbers (clamped later), or both null to clear. Anything else is an error.
export function parsePositionBody(body: unknown): { ok: true; x: number | null; y: number | null } | { ok: false } {
  const { x, y } = (body ?? {}) as { x?: unknown; y?: unknown }
  if (x === null && y === null) return { ok: true, x: null, y: null }
  if (typeof x === 'number' && typeof y === 'number' && Number.isFinite(x) && Number.isFinite(y)) return { ok: true, x, y }
  return { ok: false }
}

// Body of PATCH /api/table/images/crop. `crop: null` clears.
export function parseCropBody(body: unknown):
  { ok: true; ownerType: ArtOwnerType; ownerRef: string; crop: TokenCrop | null } | { ok: false } {
  const { ownerType: rawOwner, ownerRef, crop } = (body ?? {}) as { ownerType?: unknown; ownerRef?: unknown; crop?: unknown }
  const ownerType = tokenOwnerType(rawOwner)
  if (!ownerType || typeof ownerRef !== 'string' || !ownerRef) return { ok: false }
  if (crop === null) return { ok: true, ownerType, ownerRef, crop: null }
  const { x, y, zoom, aspect } = (crop ?? {}) as Record<string, unknown>
  const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
  if (fin(x) && fin(y) && fin(zoom) && fin(aspect) && x >= 0 && x <= 1 && y >= 0 && y <= 1 && zoom >= 1 && zoom <= 4 && aspect > 0) {
    return { ok: true, ownerType, ownerRef, crop: { x, y, zoom, aspect } }
  }
  return { ok: false }
}

// The art overlay: resolved on each request, so removed art reads as no reveal.
export function tableReveal(db: Database, sessionId: number): { url: string; label: string; ownerType: TableImageOwnerType; ownerRef: string } | null {
  const reveal = db.getTableReveal(sessionId)
  const file = reveal ? db.getTableImage(reveal.ownerType, reveal.ownerRef) : null
  return reveal && file ? { url: `/api/table/images/${file}`, label: reveal.label, ownerType: reveal.ownerType, ownerRef: reveal.ownerRef } : null
}

// Body of POST .../reveal.
export function parseRevealBody(body: unknown): { ok: true; ownerType: ArtOwnerType; ownerRef: string } | { ok: false } {
  const { ownerType: rawOwner, ownerRef } = (body ?? {}) as { ownerType?: unknown; ownerRef?: unknown }
  const ownerType = tokenOwnerType(rawOwner)
  if (!ownerType || typeof ownerRef !== 'string' || !ownerRef) return { ok: false }
  return { ok: true, ownerType, ownerRef }
}

// Caption for a reveal: the vault entity's name, else the slug.
export function revealLabel(entity: { data?: Record<string, unknown> } | null | undefined, ref: string): string {
  const name = entity?.data?.name
  return typeof name === 'string' && name ? name : ref
}
