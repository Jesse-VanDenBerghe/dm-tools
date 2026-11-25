import { join } from 'path'

export const TABLE_IMAGE_OWNER_TYPES = ['scene', 'scene_combat', 'session', 'campaign'] as const

export function tableImagesDir(slug: string): string {
  return join(process.env.DATA_DIR || join(process.cwd(), 'data'), 'images', slug)
}
