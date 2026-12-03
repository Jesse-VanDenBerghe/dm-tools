import { appDb } from '~/server/utils/appDbInstance'
import { getConfiguredAiProvider } from '~/server/utils/aiSettings'

export default defineEventHandler(() => {
  return {
    vault_path: appDb.getSetting('vault_path'),
    active_campaign_id: appDb.getSetting('active_campaign_id'),
    ai_provider: getConfiguredAiProvider(appDb),
    ai_model: appDb.getSetting('ai_model') ?? '',
  }
})
