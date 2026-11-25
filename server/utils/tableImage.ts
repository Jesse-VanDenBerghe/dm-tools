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

// Session cover: its own image -> first flow scene with an image -> campaign default.
export function resolveSessionCover(opts: {
  sessionId: number
  sceneSlugs: string[]
  lookup: (type: TableImageOwnerType, ref: string) => string | null
}): string | null {
  const { sessionId, sceneSlugs, lookup } = opts
  return lookup('session', String(sessionId))
    ?? sceneSlugs.map(s => lookup('scene', s)).find(Boolean)
    ?? lookup('campaign', 'default')
}
