import type { TableImageOwnerType } from '~/server/utils/db'

// Priority: combat+scene combat image -> scene image -> session image -> campaign default.
export function resolveTableImage(opts: {
  combatActive: boolean
  sceneSlug: string | null
  sessionId: number
  lookup: (type: TableImageOwnerType, ref: string) => string | null
}): string | null {
  const { combatActive, sceneSlug, sessionId, lookup } = opts
  return (sceneSlug && combatActive ? lookup('scene_combat', sceneSlug) : null)
    ?? (sceneSlug ? lookup('scene', sceneSlug) : null)
    ?? lookup('session', String(sessionId))
    ?? lookup('campaign', 'default')
}
