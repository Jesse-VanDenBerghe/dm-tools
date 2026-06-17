import type { VaultService } from '~/server/utils/vault'

export default defineEventHandler(async (event) => {
  const vault = event.context.vault as VaultService
  const body = await readBody(event)
  const { type, slug, data, content } = body

  if (!type || !slug || !data) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required fields: type, slug, data',
    })
  }

  data.slug = slug
  await vault.writeEntity(type, slug, data, content ?? '')
  const entity = await vault.readEntity(type, slug)
  return { ...entity, entityType: type }
})
