import { unlinkSync } from 'fs'
import { join } from 'path'
import type { Database, TableImageOwnerType } from './db'

export const TABLE_IMAGE_OWNER_TYPES = ['scene', 'scene_combat', 'session', 'campaign', 'adversary_token', 'pc_token', 'npc_token'] as const

export function tableImagesDir(slug: string): string {
  return join(process.env.DATA_DIR || join(process.cwd(), 'data'), 'images', slug)
}

// Clears an owner's link and deletes its file; returns the removed filename.
export function removeTableImage(db: Database, campaignSlug: string, type: TableImageOwnerType, ref: string): string | null {
  if (type === 'scene') {
    // A scene has a gallery: remove every image in it.
    for (const img of db.listSceneImages(ref)) removeSceneImage(db, campaignSlug, ref, img.id)
    return null
  }
  const cleared = db.clearTableImage(type, ref)
  if (cleared) { try { unlinkSync(join(tableImagesDir(campaignSlug), cleared)) } catch { /* already gone */ } }
  return cleared
}

export function removeSceneImage(db: Database, campaignSlug: string, sceneSlug: string, id: number): string | null {
  const deleted = db.deleteSceneImage(sceneSlug, id)
  if (deleted) { try { unlinkSync(join(tableImagesDir(campaignSlug), deleted)) } catch { /* already gone */ } }
  return deleted
}

export function tokenOwnerType(v: unknown): 'pc_token' | 'adversary_token' | 'npc_token' | null {
  return v === 'pc_token' || v === 'adversary_token' || v === 'npc_token' ? v : null
}
