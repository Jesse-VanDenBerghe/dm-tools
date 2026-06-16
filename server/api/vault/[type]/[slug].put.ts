import { vault } from '~/server/utils/vaultInstance'

export default defineEventHandler(async (event) => {
  const type = getRouterParam(event, 'type')!
  const slug = getRouterParam(event, 'slug')!
  const body = await readBody(event)
  const { data, content } = body

  await vault.writeEntity(type, slug, data ?? {}, content ?? '')
  const entity = await vault.readEntity(type, slug)
  return { ...entity, entityType: type }
})
