import type { Database } from '~/server/utils/db'
import type { VaultService } from '~/server/utils/vault'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const vault = event.context.vault as VaultService
  const sessionId = Number(getRouterParam(event, 'id'))
  const sceneSlug = getRouterParam(event, 'slug')!

  // Revert scene status from active to prepared
  try {
    const scene = await vault.readEntity('scene', sceneSlug)
    if (scene.data.status === 'active') {
      await vault.writeEntity('scene', sceneSlug, { ...scene.data, status: 'prepared' }, scene.body)
    }
  } catch {
    // Scene may have been deleted from vault
  }

  db.removeSessionScene(sessionId, sceneSlug)
  return { success: true }
})
