export const DEFAULT_ENTITY_PATHS: Record<string, string> = {
  npc: 'world/npcs',
  location: 'world/locations',
  faction: 'world/factions',
  item: 'world/items',
  lore: 'world/lore',
  scene: 'world/scenes',
  session: 'sessions',
  pc: 'world/characters',
  adversary: 'world/adversaries',
  environment: 'world/environments',
  gmnote: 'gm-notes',
}

export const ENTITY_TYPES = Object.keys(DEFAULT_ENTITY_PATHS)
