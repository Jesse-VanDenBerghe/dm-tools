import { appDb } from '~/server/utils/appDbInstance'
import { DEFAULT_ENTITY_PATHS } from '~/server/utils/entityTypes'

export default defineEventHandler(async (event) => {
  const id = Number(getRouterParam(event, 'id'))
  const body = await readBody(event)

  const campaign = appDb.getCampaign(id)
  if (!campaign) {
    throw createError({ statusCode: 404, statusMessage: 'Campaign not found' })
  }

  const updates: Record<string, string> = {}
  if (body.name?.trim()) updates.name = body.name.trim()
  if (body.vaultSubPath?.trim()) updates.vaultSubPath = body.vaultSubPath.trim()

  appDb.updateCampaign(id, updates)

  if (body.entityPaths && typeof body.entityPaths === 'object') {
    const overrides: Record<string, string> = {}
    for (const [type, path] of Object.entries(body.entityPaths as Record<string, string>)) {
      if (type in DEFAULT_ENTITY_PATHS && path.trim() !== DEFAULT_ENTITY_PATHS[type]) {
        overrides[type] = path.trim()
      }
    }
    appDb.setEntityPaths(id, overrides)
  }

  const updated = appDb.getCampaign(id)!
  const pathOverrides = appDb.getEntityPaths(id)
  const entityPaths: Record<string, string> = {}
  for (const [type, defaultPath] of Object.entries(DEFAULT_ENTITY_PATHS)) {
    entityPaths[type] = pathOverrides[type] ?? defaultPath
  }

  return { ...updated, entityPaths }
})
