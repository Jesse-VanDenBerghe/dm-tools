import { appDb } from '~/server/utils/appDbInstance'
import { getCampaignDb } from '~/server/utils/campaignDbManager'
import { VaultService } from '~/server/utils/vault'
import { join } from 'path'

const EXEMPT_PREFIXES = ['/api/settings', '/api/campaigns']

export default defineEventHandler((event) => {
  const path = getRequestURL(event).pathname

  if (!path.startsWith('/api/')) return
  if (EXEMPT_PREFIXES.some(p => path.startsWith(p))) return

  const vaultPath = appDb.getSetting('vault_path')
  if (!vaultPath) {
    throw createError({ statusCode: 412, statusMessage: 'vault_path_not_configured' })
  }

  const activeCampaignId = appDb.getSetting('active_campaign_id')
  if (!activeCampaignId) {
    throw createError({ statusCode: 412, statusMessage: 'no_active_campaign' })
  }

  const campaign = appDb.getCampaign(Number(activeCampaignId))
  if (!campaign) {
    throw createError({ statusCode: 412, statusMessage: 'active_campaign_not_found' })
  }

  const entityPaths = appDb.getEntityPaths(campaign.id)

  event.context.campaign = campaign
  event.context.db = getCampaignDb(campaign.slug)
  event.context.vault = new VaultService(join(vaultPath, campaign.vaultSubPath), entityPaths)
})
