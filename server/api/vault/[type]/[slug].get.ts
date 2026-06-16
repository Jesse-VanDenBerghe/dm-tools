import { vault } from '~/server/utils/vaultInstance'

export default defineEventHandler(async (event) => {
  const type = getRouterParam(event, 'type')!
  const slug = getRouterParam(event, 'slug')!

  try {
    const entity = await vault.readEntity(type, slug)
    return { ...entity, entityType: type }
  } catch {
    throw createError({
      statusCode: 404,
      statusMessage: `Entity not found: ${type}/${slug}`,
    })
  }
})
