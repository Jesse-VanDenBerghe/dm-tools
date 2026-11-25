import type { VaultService } from '~/server/utils/vault'
import type { Database } from '~/server/utils/db'
import { ENTITY_TYPES } from '~/server/utils/entityTypes'

export default defineEventHandler(async (event) => {
  const vault = event.context.vault as VaultService
  const { type } = getQuery(event)

  if (type) {
    const entities = await vault.listEntities(type as string)
    if (type !== 'scene') return entities.map((e) => ({ ...e, entityType: type }))
    const db = event.context.db as Database
    return entities.map((e) => {
      const image = db.getTableImage('scene', e.slug)
      return { ...e, entityType: type, image: image ? `/api/table/images/${image}` : null }
    })
  }

  const results = []
  for (const t of ENTITY_TYPES) {
    const entities = await vault.listEntities(t)
    results.push(...entities.map((e) => ({ ...e, entityType: t })))
  }
  return results
})
