import { basename } from 'path'
import type { VaultService } from '~/server/utils/vault'
import type { Campaign } from '~/server/utils/appDb'
import { appDb } from '~/server/utils/appDbInstance'

export default defineEventHandler(async (event) => {
  const vault = event.context.vault as VaultService
  const campaign = event.context.campaign as Campaign
  const type = getRouterParam(event, 'type')!
  const slug = getRouterParam(event, 'slug')!

  try {
    const entity = await vault.readEntity(type, slug)
    const name = String(entity.data.name ?? slug)

    const vaultPath = appDb.getSetting('vault_path') ?? ''
    const vaultName = basename(vaultPath)
    const typeDir = vault.getTypeDir(type)
    const filePath = `${campaign.vaultSubPath}/${typeDir}/${name}`
    const obsidianUri = `obsidian://open?vault=${encodeURIComponent(vaultName)}&file=${encodeURIComponent(filePath)}`

    return { ...entity, entityType: type, obsidianUri }
  } catch {
    throw createError({
      statusCode: 404,
      statusMessage: `Entity not found: ${type}/${slug}`,
    })
  }
})
