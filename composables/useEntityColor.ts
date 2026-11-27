const ENTITY_COLORS: Record<string, { color: string; bg: string }> = {
  npc: { color: 'var(--entity-npc)', bg: 'var(--entity-npc-bg)' },
  location: { color: 'var(--entity-location)', bg: 'var(--entity-location-bg)' },
  faction: { color: 'var(--entity-faction)', bg: 'var(--entity-faction-bg)' },
  item: { color: 'var(--entity-item)', bg: 'var(--entity-item-bg)' },
  lore: { color: 'var(--entity-lore)', bg: 'var(--entity-lore-bg)' },
  scene: { color: 'var(--entity-scene)', bg: 'var(--entity-scene-bg)' },
  pc: { color: 'var(--entity-pc)', bg: 'var(--entity-pc-bg)' },
  adversary: { color: 'var(--entity-adversary)', bg: 'var(--entity-adversary-bg)' },
  environment: { color: 'var(--entity-environment)', bg: 'var(--entity-environment-bg)' },
  gmnote: { color: 'var(--entity-gmnote)', bg: 'var(--entity-gmnote-bg)' },
}

const DEFAULT_COLOR = { color: 'var(--text-muted)', bg: 'var(--bg-tertiary)' }

export function useEntityColor(type: string | Ref<string>) {
  return computed(() => {
    const t = unref(type)
    return ENTITY_COLORS[t] ?? DEFAULT_COLOR
  })
}
