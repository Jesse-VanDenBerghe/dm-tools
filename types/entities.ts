import type { FunctionalComponent } from 'vue'
import { Users, MapPin, Shield, Sword, Swords, Trees, ScrollText, Clapperboard, UserRound } from '@lucide/vue'

export interface VaultScene {
  data: Record<string, unknown>
  body: string
  slug: string
}

export interface ResolvedEntity {
  data: Record<string, unknown>
  slug: string
  type: string
}

export interface EntitySearchResult {
  data: Record<string, unknown>
  body: string
  slug: string
  entityType: string
}

export const ENTITY_TYPE_ICONS: Record<string, FunctionalComponent> = {
  npc: Users,
  location: MapPin,
  faction: Shield,
  item: Sword,
  lore: ScrollText,
  scene: Clapperboard,
  pc: UserRound,
  adversary: Swords,
  environment: Trees,
}

export const SCENE_TYPE_COLORS: Record<string, string> = {
  roleplay: '#508a70',
  social: '#508a70',
  combat: '#c85060',
  exploration: '#c89064',
  puzzle: '#9080b8',
  travel: '#5a9aaa',
}
