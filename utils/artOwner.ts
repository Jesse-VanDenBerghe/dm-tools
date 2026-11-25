/** Entity type -> table_images owner type holding its art + token. The one place that lists them. */
export const ART_OWNER_BY_TYPE = {
  adversary: 'adversary_token',
  pc: 'pc_token',
  npc: 'npc_token',
  location: 'location_token',
  faction: 'faction_token',
  item: 'item_token',
  lore: 'lore_token',
  environment: 'environment_token',
} as const

export type ArtEntityType = keyof typeof ART_OWNER_BY_TYPE
export type ArtOwnerType = typeof ART_OWNER_BY_TYPE[ArtEntityType]

export const ART_OWNER_TYPES = Object.values(ART_OWNER_BY_TYPE) as ArtOwnerType[]

export function artOwnerType(entityType: unknown): ArtOwnerType | null {
  return typeof entityType === 'string' && Object.hasOwn(ART_OWNER_BY_TYPE, entityType) ? ART_OWNER_BY_TYPE[entityType as ArtEntityType] : null
}

export function entityTypeForArtOwner(owner: unknown): ArtEntityType | null {
  return (Object.keys(ART_OWNER_BY_TYPE) as ArtEntityType[]).find(k => ART_OWNER_BY_TYPE[k] === owner) ?? null
}
