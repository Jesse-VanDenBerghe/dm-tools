import { appDb } from '~/server/utils/appDbInstance'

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
  return appDb.getCampaign(id)
})
