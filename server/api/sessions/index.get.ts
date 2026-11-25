import type { Database } from '~/server/utils/db'
import type { VaultService } from '~/server/utils/vault'
import { resolveSessionCover } from '~/server/utils/tableImage'

// Sessions plus what the timeline page shows per session: cover, recap excerpt, scenes, threads.
export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const vault = event.context.vault as VaultService
  const lookup = db.getTableImage.bind(db)
  const sceneNames = new Map((await vault.listEntities('scene')).map(e => [e.slug, String(e.data.name ?? e.slug)]))
  const threads = db.listThreads().map(t => ({ title: t.title, scenes: db.getThreadScenes(t.id) }))

  return db.listSessions().map((s) => {
    const sceneSlugs = db.getFlowBlocks(s.id).filter(b => b.blockType === 'scene' && b.sceneSlug).map(b => b.sceneSlug!)
    const cover = resolveSessionCover({ sessionId: s.id, sceneSlugs, lookup })
    const recap = db.getSessionRecap(s.id)?.playerRecap?.trim()
    return {
      ...s,
      cover: cover ? `/api/table/images/${cover}` : null,
      recapExcerpt: recap ? recap.slice(0, 280) : null,
      scenes: sceneSlugs.map(slug => ({ slug, name: sceneNames.get(slug) ?? slug, active: slug === s.activeSceneSlug })),
      threads: threads.filter(t => t.scenes.some(sc => sceneSlugs.includes(sc))).map(t => t.title),
      recentEvents: s.phase === 'run' ? db.getTimelineEvents(s.id).filter(e => !e.deleted).slice(-3).map(e => e.editedContent ?? e.content) : [],
      eventCount: s.phase === 'recap' ? db.getTimelineEvents(s.id).filter(e => !e.deleted).length : 0,
    }
  })
})
