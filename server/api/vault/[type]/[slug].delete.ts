import type { VaultService } from '~/server/utils/vault'
import type { Database } from '~/server/utils/db'
import { artOwnerType } from '~/utils/artOwner'
import { removeTableImage } from '~/server/utils/tableImages'

export default defineEventHandler(async (event) => {
  const vault = event.context.vault as VaultService
  const type = getRouterParam(event, 'type')!
  const slug = getRouterParam(event, 'slug')!

  try {
    await vault.deleteEntity(type, slug)
  } catch {
    throw createError({
      statusCode: 404,
      statusMessage: `Entity not found: ${type}/${slug}`,
    })
  }
  const db = event.context.db as Database
  if (type === 'scene') {
    for (const owner of ['scene', 'scene_combat'] as const) removeTableImage(db, event.context.campaign.slug, owner, slug)
  } else {
    const owner = artOwnerType(type)
    if (owner) removeTableImage(db, event.context.campaign.slug, owner, slug)
  }
  return { success: true }
})
