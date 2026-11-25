import { unlinkSync } from 'fs'
import { join } from 'path'
import type { Database, TableImageOwnerType } from './db'

export const TABLE_IMAGE_OWNER_TYPES = ['scene', 'scene_combat', 'session', 'campaign'] as const

export function tableImagesDir(slug: string): string {
  return join(process.env.DATA_DIR || join(process.cwd(), 'data'), 'images', slug)
}

// Clears an owner's link and deletes its file; returns the removed filename.
export function removeTableImage(db: Database, campaignSlug: string, type: TableImageOwnerType, ref: string): string | null {
  const cleared = db.clearTableImage(type, ref)
  if (cleared) { try { unlinkSync(join(tableImagesDir(campaignSlug), cleared)) } catch { /* already gone */ } }
  return cleared
}
