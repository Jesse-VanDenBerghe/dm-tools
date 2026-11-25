import type { Database } from '~/server/utils/db'
import { resolveTableImage } from '~/server/utils/tableImage'
import { tableMap, tableReveal } from '~/server/utils/tableTokens'

// Player-safe snapshot: only what the table is allowed to see.
export default defineEventHandler((event) => {
  const db = event.context.db as Database
  const sessionId = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(sessionId)) throw createError({ statusCode: 400, statusMessage: 'Invalid session id' })

  const state = db.getCombatState(sessionId)
  const sceneSlug = db.getActiveSceneSlug(sessionId)
  const file = resolveTableImage({ combatActive: !!state?.active, sceneSlug, sessionId, lookup: (t, r) => db.getTableImage(t, r) })
  return {
    fear: db.getCampaignFear() ?? state?.fear ?? 0,
    image: file ? `/api/table/images/${file}` : null,
    map: tableMap(db, sessionId),
    reveal: tableReveal(db, sessionId),
    countdowns: db.listCountdowns(sessionId, sceneSlug)
      .filter(c => c.active && c.tableVisibility !== 'hidden')
      .map(c => ({ id: c.id, label: c.tableVisibility === 'mystery' ? null : c.label, current: c.current, max: c.max, visibility: c.tableVisibility })),
  }
})
