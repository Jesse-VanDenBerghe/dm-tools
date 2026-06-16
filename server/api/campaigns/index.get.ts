import { appDb } from '~/server/utils/appDbInstance'

export default defineEventHandler(() => {
  return appDb.listCampaigns()
})
