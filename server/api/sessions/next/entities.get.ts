import type { Database } from '~/server/utils/db'
import type { VaultService } from '~/server/utils/vault'
import { collectSceneEntities, pickNextSession, sessionLabel, sessionSceneSlugs, type NextSessionEntities } from '~/server/utils/nextSession'

// What the next session's scenes bring, for the "Next session" filter on the world list pages.
export default defineEventHandler(async (event): Promise<NextSessionEntities | null> => {
  const db = event.context.db as Database
  const vault = event.context.vault as VaultService
  const session = pickNextSession(db.listSessions())
  if (!session) return null

  const scenes = []
  for (const sceneSlug of sessionSceneSlugs(db.getFlowBlocks(session.id), db.getSessionScenes(session.id))) {
    try { scenes.push(await vault.readEntity('scene', sceneSlug)) } catch { /* scene file gone */ }
  }
  const resolveNpc = async (name: string) => {
    for (const read of [() => vault.readEntityByName('npc', name), () => vault.readEntity('npc', name)]) {
      try { return (await read()).slug } catch { /* try next */ }
    }
    return null
  }
  return { sessionId: session.id, label: sessionLabel(session), scenes: scenes.map(s => s.slug), ...await collectSceneEntities(scenes, resolveNpc) }
})
