import type { Campaign } from '~/server/utils/appDb'

interface CampaignRegistry {
  settings: {
    vault_path?: string
    active_campaign_id?: string
    ai_provider?: 'claude' | 'agy'
    ai_model?: string
  }
  campaigns: Campaign[]
}

export function useCampaignRegistry() {
  const api = useApi()
  const request = useAsyncData<CampaignRegistry>('campaign-registry', async () => {
    const [settings, campaigns] = await Promise.all([
      api.get<CampaignRegistry['settings']>('/api/settings'),
      api.get<Campaign[]>('/api/campaigns'),
    ])
    return { settings, campaigns }
  }, {
    default: () => ({ settings: {}, campaigns: [] }),
  })

  async function refresh() {
    await request.refresh()
    if (request.error.value) throw request.error.value
  }

  return { request, refresh }
}
