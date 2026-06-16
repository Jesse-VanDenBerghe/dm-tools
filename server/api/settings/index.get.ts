import { appDb } from '~/server/utils/appDbInstance'

export default defineEventHandler(() => {
  return {
    vault_path: appDb.getSetting('vault_path'),
    active_campaign_id: appDb.getSetting('active_campaign_id'),
  }
})
