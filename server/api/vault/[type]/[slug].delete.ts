import type { VaultService } from '~/server/utils/vault'

export default defineEventHandler(async (event) => {
  const vault = event.context.vault as VaultService
  const type = getRouterParam(event, 'type')!
  const slug = getRouterParam(event, 'slug')!

  try {
    await vault.deleteEntity(type, slug)
    return { success: true }
  } catch {
    throw createError({
      statusCode: 404,
      statusMessage: `Entity not found: ${type}/${slug}`,
    })
  }
})
