import type { VaultService } from '~/server/utils/vault'
import { ENTITY_TYPES } from '~/server/utils/entityTypes'

export default defineEventHandler(async (event) => {
  const vault = event.context.vault as VaultService
  const name = decodeURIComponent(getRouterParam(event, 'slug')!)

  for (const type of ENTITY_TYPES) {
    try {
      const entity = await vault.readEntityByName(type, name)
      return { entityType: type, slug: entity.slug }
    } catch {
      try {
        const entity = await vault.readEntity(type, name)
        return { entityType: type, slug: entity.slug }
      } catch {
        continue
      }
    }
  }

  throw createError({
    statusCode: 404,
    statusMessage: `No entity found with name: ${name}`,
  })
})
