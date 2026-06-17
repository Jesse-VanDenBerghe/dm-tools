import { appDb } from '~/server/utils/appDbInstance'
import { DEFAULT_ENTITY_PATHS } from '~/server/utils/entityTypes'

export default defineEventHandler((event) => {
  const id = Number(getRouterParam(event, 'id'))
  const campaign = appDb.getCampaign(id)

  if (!campaign) {
    throw createError({ statusCode: 404, statusMessage: 'Campaign not found' })
  }

  const overrides = appDb.getEntityPaths(id)
  const entityPaths: Record<string, string> = {}
  for (const [type, defaultPath] of Object.entries(DEFAULT_ENTITY_PATHS)) {
    entityPaths[type] = overrides[type] ?? defaultPath
  }

  return { ...campaign, entityPaths }
})
