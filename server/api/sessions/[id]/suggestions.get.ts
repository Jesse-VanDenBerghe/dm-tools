import type { Database } from '~/server/utils/db'
import type { VaultService } from '~/server/utils/vault'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const vault = event.context.vault as VaultService
  const sessionId = Number(getRouterParam(event, 'id'))

  const currentScenes = db.getSessionScenes(sessionId)
  const currentSlugs = new Set(currentScenes.map(s => s.sceneSlug))

  const openThreads = db.listThreads('open')
  const fromThreads: Array<{ thread: { id: number; description: string }; scenes: string[] }> = []

  for (const thread of openThreads) {
    const linkedSlugs = db.getThreadScenes(thread.id)
    const available: string[] = []
    for (const slug of linkedSlugs) {
      if (currentSlugs.has(slug)) continue
      try {
        const scene = await vault.readEntity('scene', slug)
        if (scene.data.status === 'prepared' || scene.data.status === 'skipped') {
          available.push(slug)
        }
      } catch {
        // Scene deleted from vault
      }
    }
    if (available.length > 0) {
      fromThreads.push({ thread: { id: thread.id, description: thread.description }, scenes: available })
    }
  }

  const allSessions = db.listSessions()
  const currentIdx = allSessions.findIndex(s => s.id === sessionId)
  const fromPrevious: string[] = []

  if (currentIdx >= 0 && currentIdx < allSessions.length - 1) {
    const prevSession = allSessions[currentIdx + 1]
    const prevScenes = db.getSessionScenes(prevSession.id)
    for (const ps of prevScenes) {
      if (currentSlugs.has(ps.sceneSlug)) continue
      try {
        const scene = await vault.readEntity('scene', ps.sceneSlug)
        if (scene.data.status === 'skipped') {
          fromPrevious.push(ps.sceneSlug)
        }
      } catch {
        // Scene deleted
      }
    }
  }

  return { fromThreads, fromPrevious }
})
