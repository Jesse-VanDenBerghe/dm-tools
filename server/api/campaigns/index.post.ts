import { appDb } from '~/server/utils/appDbInstance'

function slugify(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const name = body.name?.trim()

  if (!name) {
    throw createError({ statusCode: 400, statusMessage: 'name is required' })
  }

  const slug = body.slug?.trim() || slugify(name)
  const vaultSubPath = body.vaultSubPath?.trim() || slug

  const campaign = appDb.createCampaign({ name, slug, vaultSubPath })

  if (appDb.listCampaigns().length === 1) {
    appDb.setSetting('active_campaign_id', String(campaign.id))
  }

  return campaign
})
