import type { VaultService } from '~/server/utils/vault'

const ALL_TYPES = ['npc', 'location', 'faction', 'item', 'lore', 'scene']

export default defineEventHandler(async (event) => {
  const vault = event.context.vault as VaultService
  const slug = getRouterParam(event, 'slug')!

  for (const type of ALL_TYPES) {
    try {
      await vault.readEntity(type, slug)
      return { entityType: type, slug }
    } catch {
      continue
    }
  }

  throw createError({
    statusCode: 404,
    statusMessage: `No entity found with slug: ${slug}`,
  })
})
