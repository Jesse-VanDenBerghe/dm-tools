import type { Database } from '~/server/utils/db'
import type { VaultService } from '~/server/utils/vault'
import { mapTokenImage } from '~/server/utils/tableTokens'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const vault = event.context.vault as VaultService
  const body = await readBody(event)
  const { sessionId, entitySlug, label: rawLabel } = (body ?? {}) as {
    sessionId?: unknown
    entitySlug?: unknown
    label?: unknown
  }

  if (!Number.isInteger(sessionId) || (sessionId as number) <= 0 || typeof entitySlug !== 'string' || !/^[\w-]+$/.test(entitySlug)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid sessionId or entitySlug' })
  }

  const sid = sessionId as number
  if (!db.getSession(sid)) {
    throw createError({ statusCode: 404, statusMessage: 'Session not found' })
  }

  let label = typeof rawLabel === 'string' && rawLabel.trim() ? rawLabel.trim() : ''
  if (!label) {
    try {
      const npc = await vault.readEntity('npc', entitySlug)
      label = String(npc.data.name ?? entitySlug)
    } catch {
      label = entitySlug
    }
  }

  const token = db.addMapToken(sid, { entityType: 'npc', entitySlug, label })
  return { token, image: mapTokenImage(db, token) }
})
