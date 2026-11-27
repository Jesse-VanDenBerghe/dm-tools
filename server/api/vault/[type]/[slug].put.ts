import type { VaultService } from '~/server/utils/vault'
import type { Database } from '~/server/utils/db'

export default defineEventHandler(async (event) => {
  const vault = event.context.vault as VaultService
  const type = getRouterParam(event, 'type')!
  const slug = getRouterParam(event, 'slug')!
  const body = await readBody(event)
  const { data, content } = body

  await vault.writeEntity(type, slug, data ?? {}, content)
  const entity = await vault.readEntity(type, slug)
  if (type === 'adversary' || type === 'npc' || type === 'environment') {
    (event.context.db as Database).syncTemplateActions(type, slug, entity.data.actions)
  }
  return { ...entity, entityType: type }
})
