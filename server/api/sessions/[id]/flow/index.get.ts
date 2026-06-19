import type { Database } from '~/server/utils/db'

export default defineEventHandler((event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))
  const blocks = db.getFlowBlocks(id)

  if (blocks.length === 0) {
    const scenes = db.getSessionScenes(id)
    if (scenes.length > 0) {
      for (const scene of scenes) {
        const blockType = scene.role === 'backup' ? 'backup' : 'scene'
        db.createFlowBlock(id, { blockType, sceneSlug: scene.sceneSlug, sortOrder: scene.sortOrder })
      }
      return db.getFlowBlocks(id)
    }
  }

  return blocks
})
