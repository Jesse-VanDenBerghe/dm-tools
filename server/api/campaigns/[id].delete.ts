import { unlinkSync, existsSync, rmSync } from 'fs'
import { join } from 'path'
import { appDb } from '~/server/utils/appDbInstance'
import { closeCampaignDb } from '~/server/utils/campaignDbManager'
import { tableImagesDir } from '~/server/utils/tableImages'

export default defineEventHandler((event) => {
  const id = Number(getRouterParam(event, 'id'))
  const campaign = appDb.getCampaign(id)

  if (!campaign) {
    throw createError({ statusCode: 404, statusMessage: 'Campaign not found' })
  }

  closeCampaignDb(campaign.slug)

  const dbFile = join(process.cwd(), 'data', `${campaign.slug}.db`)
  if (existsSync(dbFile)) unlinkSync(dbFile)

  const walFile = dbFile + '-wal'
  if (existsSync(walFile)) unlinkSync(walFile)

  const shmFile = dbFile + '-shm'
  if (existsSync(shmFile)) unlinkSync(shmFile)

  rmSync(tableImagesDir(campaign.slug), { recursive: true, force: true })

  appDb.deleteCampaign(id)

  const activeCampaignId = appDb.getSetting('active_campaign_id')
  if (activeCampaignId === String(id)) {
    appDb.deleteSetting('active_campaign_id')
  }

  return { deleted: true }
})
