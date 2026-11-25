import type { Database } from '~/server/utils/db'
import type { VaultService } from '~/server/utils/vault'
import { entityTypeForArtOwner } from '~/utils/artOwner'
import { parseRevealBody, revealLabel } from '~/server/utils/tableTokens'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const vault = event.context.vault as VaultService
  const sessionId = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(sessionId)) throw createError({ statusCode: 400, statusMessage: 'Invalid session id' })
  const session = db.getSession(sessionId)
  if (!session) throw createError({ statusCode: 404, statusMessage: 'Session not found' })
  if (session.phase === 'finished') throw createError({ statusCode: 409, statusMessage: 'Session is finished' })
  const body = parseRevealBody(await readBody(event))
  if (!body.ok) throw createError({ statusCode: 400, statusMessage: 'Invalid reveal body' })
  if (!db.getTableImage(body.ownerType, body.ownerRef)) throw createError({ statusCode: 404, statusMessage: 'No art to show' })
  // Caption is the vault name; a missing entity falls back to the slug.
  const entity = await vault.readEntity(entityTypeForArtOwner(body.ownerType)!, body.ownerRef).catch(() => null)
  const label = revealLabel(entity, body.ownerRef)
  db.setTableReveal(sessionId, { ownerType: body.ownerType, ownerRef: body.ownerRef, label })
  return { label }
})
