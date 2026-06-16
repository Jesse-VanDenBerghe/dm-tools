import { appDb } from '~/server/utils/appDbInstance'

export default defineEventHandler((event) => {
  const id = Number(getRouterParam(event, 'id'))
  const campaign = appDb.getCampaign(id)

  if (!campaign) {
    throw createError({ statusCode: 404, statusMessage: 'Campaign not found' })
  }

  return campaign
})
