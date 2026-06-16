import type { VaultService } from '~/server/utils/vault'

const ALL_TYPES = ['npc', 'location', 'faction', 'item', 'lore']

export default defineEventHandler(async (event) => {
  const vault = event.context.vault as VaultService
  const { type } = getQuery(event)

  if (type) {
    const entities = await vault.listEntities(type as string)
    return entities.map((e) => ({ ...e, entityType: type }))
  }

  const results = []
  for (const t of ALL_TYPES) {
    const entities = await vault.listEntities(t)
    results.push(...entities.map((e) => ({ ...e, entityType: t })))
  }
  return results
})
