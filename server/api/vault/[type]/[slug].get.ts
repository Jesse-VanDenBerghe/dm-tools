import { basename } from 'path'
import type { VaultService } from '~/server/utils/vault'
import type { Campaign } from '~/server/utils/appDb'
import { appDb } from '~/server/utils/appDbInstance'
import { buildEntityContextBundle } from '~/server/utils/entityContext'

export default defineEventHandler(async (event) => {
  const vault = event.context.vault as VaultService
  const campaign = event.context.campaign as Campaign
  const type = getRouterParam(event, 'type')!
  const slug = getRouterParam(event, 'slug')!
  const includeContextQuery = getQuery(event).includeContext
  const includeContext = includeContextQuery === '1' || includeContextQuery === 'true'

  try {
    const entity = await vault.readEntity(type, slug)
    const name = String(entity.data.name ?? slug)

    const vaultPath = appDb.getSetting('vault_path') ?? ''
    const vaultName = basename(vaultPath)
    const typeDir = vault.getTypeDir(type)
    const filePath = `${campaign.vaultSubPath}/${typeDir}/${name}`
    const obsidianUri = `obsidian://open?vault=${encodeURIComponent(vaultName)}&file=${encodeURIComponent(filePath)}`

    if (!includeContext) {
      return { ...entity, entityType: type, obsidianUri }
    }

    const bundle = await buildEntityContextBundle(vault, type, slug)
    return {
      ...bundle.entity,
      entityType: type,
      obsidianUri,
      linked: bundle.linked,
      backlinks: bundle.backlinks,
    }
  } catch {
    throw createError({
      statusCode: 404,
      statusMessage: `Entity not found: ${type}/${slug}`,
    })
  }
})
