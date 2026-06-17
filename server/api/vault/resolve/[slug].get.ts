import type { VaultService } from '~/server/utils/vault'

const ALL_TYPES = ['npc', 'location', 'faction', 'item', 'lore', 'scene']

export default defineEventHandler(async (event) => {
  const vault = event.context.vault as VaultService
  const name = decodeURIComponent(getRouterParam(event, 'slug')!)

  for (const type of ALL_TYPES) {
    try {
      const entity = await vault.readEntityByName(type, name)
      return { entityType: type, slug: entity.slug }
    } catch {
      continue
    }
  }

  throw createError({
    statusCode: 404,
    statusMessage: `No entity found with name: ${name}`,
  })
})
