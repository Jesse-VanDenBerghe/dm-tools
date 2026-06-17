import type { Database } from '~/server/utils/db'
import type { VaultService } from '~/server/utils/vault'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const vault = event.context.vault as VaultService
  const sessionId = Number(getRouterParam(event, 'id'))
  const body = await readBody(event)
  const { sceneSlug, role, annotation } = body

  if (!sceneSlug) {
    throw createError({ statusCode: 400, statusMessage: 'Missing required field: sceneSlug' })
  }

  if (role && !['target', 'backup'].includes(role)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid role. Must be: target or backup' })
  }

  const session = db.getSession(sessionId)
  if (!session) {
    throw createError({ statusCode: 404, statusMessage: `Session not found: ${sessionId}` })
  }

  // Update scene status in vault to 'active'
  try {
    const scene = await vault.readEntity('scene', sceneSlug)
    await vault.writeEntity('scene', sceneSlug, { ...scene.data, status: 'active' }, scene.body)
  } catch {
    // Scene may not exist in vault yet, still create the DB link
  }

  return db.addSessionScene(sessionId, { sceneSlug, role, annotation })
})
