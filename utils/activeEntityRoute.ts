import { ENTITY_TYPES } from '~/server/utils/entityTypes'

export interface ActiveEntityRef {
  entityType: string
  entitySlug: string
}

/** Extract the entity type and slug when viewing `/world/:type/:slug` (excluding `/new` and non-slug paths). */
export function parseActiveEntityRoute(path: string): ActiveEntityRef | null {
  const cleanPath = path.split(/[?#]/)[0] ?? ''
  const match = /^\/world\/([^/]+)\/([^/]+)\/?$/.exec(cleanPath)
  if (!match) return null

  let entityType: string
  let entitySlug: string
  try {
    entityType = decodeURIComponent(match[1]!)
    entitySlug = decodeURIComponent(match[2]!)
  } catch {
    return null
  }

  if (entitySlug === 'new' || !ENTITY_TYPES.includes(entityType) || !/^[\w-]+$/.test(entitySlug)) {
    return null
  }
  return { entityType, entitySlug }
}
