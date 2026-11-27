<script setup lang="ts">
import { npcStatBlock } from '~/utils/encounter'
import { entitySubtitle, primaryRelation, TYPE_LABELS } from '~/utils/entityFacts'
import { stripBackground } from '~/utils/tokenCrop'
import { ImagePlus } from '@lucide/vue'
import { ENTITY_TYPE_ICONS } from '~/types/entities'

// Art strip homed on the token crop, then eyebrow, name, subtitle and chips. Bleeds to the edges of a container
// that sets --pad-x / --pad-y to its padding. The default slot holds the actions (page only, never in compact).
// image: a plain art URL for types without token art (scenes); token art wins when both exist
// readonly: no "Add art" button (e.g. previewing a proposed entity)
const props = defineProps<{ entityType: string; slug: string; data: Record<string, unknown>; compact?: boolean; image?: string | null; readonly?: boolean }>()

const emit = defineEmits<{ 'add-art': [] }>()
const typeColor = useEntityColor(props.entityType)
const icon = ENTITY_TYPE_ICONS[props.entityType]
const owner = artOwnerType(props.entityType)
const tokens = owner ? useTokenImages(owner) : null
// scenes: their scene image (the scene page passes it; elsewhere, e.g. the slide-over, it is looked up)
const { tokenFor } = useEntityTokens()
const art = computed(() => tokens?.images.value[props.slug] ?? (props.image ? { url: props.image, crop: null } : null) ?? (props.entityType === 'scene' ? tokenFor('scene', props.slug) ?? null : null))

const root = ref<HTMLElement | null>(null)
const strip = ref({ w: 0, h: 0 })
let ro: ResizeObserver | undefined
function measure() {
  const el = root.value?.querySelector<HTMLElement>('.banner-art')
  if (el) strip.value = { w: el.clientWidth, h: el.clientHeight }
}
watch(root, (el) => { ro?.disconnect(); if (el && typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(measure); ro.observe(el); measure() } })
onBeforeUnmount(() => ro?.disconnect())
const artStyle = computed(() => {
  const a = art.value
  if (!a?.url) return { backgroundColor: 'color-mix(in srgb, var(--wash) 14%, transparent)' }
  const bg = strip.value.w && strip.value.h ? (props.compact ? stripBackground(a.crop, strip.value.w, strip.value.h, 'center 25%', 0.5, 0.4) : stripBackground(a.crop, strip.value.w, strip.value.h, 'center 25%', 0.18)) : { backgroundSize: 'cover', backgroundPosition: 'center 25%' }
  return { backgroundImage: `url("${a.url}")`, ...bg }
})

const notType = (v: unknown) => String(v ?? '').trim().toLowerCase() !== props.entityType
const relation = computed(() => primaryRelation(props.entityType, props.data))
const subtitle = computed(() => entitySubtitle(props.entityType, props.data))
const statusChip = computed(() => notType(props.data.status) ? String(props.data.status ?? '') : '')
const tags = computed(() => props.compact ? [] : (Array.isArray(props.data.tags) ? (props.data.tags as string[]) : []).filter(notType))
const fightChip = computed(() => props.entityType === 'npc' && npcStatBlock({ ...props.data, slug: props.slug }) ? `NPC · ${props.data.combatRole}` : '')

defineExpose({ art, refresh: () => tokens?.refresh() })
</script>

<template>
  <div ref="root" class="banner" :class="{ compact, noart: !art?.url }" :style="{ '--wash': typeColor.color }">
    <div class="banner-art" :style="artStyle">
      <div v-if="!art?.url" class="banner-empty">
        <component :is="icon" v-if="icon" :size="compact ? 64 : 96" :stroke-width="1.25" class="banner-icon" />
        <button v-if="!compact && owner && !readonly" type="button" class="add-art" @click="emit('add-art')"><ImagePlus :size="13" /> Add art</button>
      </div>
    </div>
    <div class="banner-text">
      <div class="banner-eyebrow">{{ TYPE_LABELS[entityType] ?? entityType }}<template v-if="relation"> · {{ relation }}</template></div>
      <h1 class="banner-name">{{ data.name }}</h1>
      <div v-if="subtitle" class="banner-subtitle">{{ subtitle }}</div>
      <div v-if="statusChip || fightChip || tags.length" class="banner-chips">
        <span v-if="statusChip" class="chip" :class="`status-${statusChip}`">{{ statusChip }}</span>
        <span v-if="fightChip" class="chip chip-accent">{{ fightChip }}</span>
        <span v-for="tag in tags" :key="tag" class="chip">{{ tag }}</span>
      </div>
    </div>
    <div v-if="!compact && $slots.default" class="banner-actions"><slot /></div>
  </div>
</template>

<style scoped>
.banner { position: relative; height: calc(230px + var(--pad-y, 28px)); display: flex; align-items: flex-end; margin: calc(-1 * var(--pad-y, 28px)) calc(-1 * var(--pad-x, 32px)) 20px; padding: 0 var(--pad-x, 32px); }
.banner.compact { height: calc(160px + var(--pad-y, 28px)); margin-bottom: 14px; }
.banner-art {
  position: absolute; left: 0; top: 0; bottom: 0; width: 60%;
  background-size: cover; background-repeat: no-repeat;
  -webkit-mask-image: linear-gradient(to right, #000 35%, transparent), linear-gradient(to bottom, #000 55%, transparent);
  mask-image: linear-gradient(to right, #000 35%, transparent), linear-gradient(to bottom, #000 55%, transparent);
  -webkit-mask-composite: source-in; mask-composite: intersect;
}
.banner.noart { height: calc(150px + var(--pad-y, 28px)); }
.banner.noart.compact { height: calc(110px + var(--pad-y, 28px)); }
.banner-empty { position: absolute; left: 18%; top: 50%; transform: translate(-50%, -50%); display: flex; flex-direction: column; align-items: center; gap: 6px; }
.banner-icon { color: var(--wash); opacity: 0.18; }
.add-art { display: inline-flex; align-items: center; gap: 4px; padding: 2px 0; background: none; border: none; color: var(--text-muted); font-size: 11px; cursor: pointer; transition: color var(--transition-fast); }
.add-art:hover { color: var(--accent); }
.compact .banner-art { width: 100%; -webkit-mask-image: linear-gradient(to bottom, #000 45%, transparent); mask-image: linear-gradient(to bottom, #000 45%, transparent); }
.compact .banner-empty { left: 50%; top: 40%; }
.banner-text { position: relative; margin-left: 42%; padding-bottom: 16px; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
.compact .banner-text { margin-left: 0; padding-bottom: 12px; }
.banner-eyebrow { font-size: 11px; letter-spacing: 2px; text-transform: uppercase; color: var(--accent); }
.compact .banner-eyebrow { font-size: 10px; letter-spacing: 1.5px; }
.banner-name { font-family: var(--font-display); font-size: 34px; font-weight: 400; line-height: 1.15; margin: 0; color: var(--text-primary); }
.compact .banner-name { font-size: 24px; }
.banner-subtitle { font-family: var(--font-display); font-style: italic; font-size: 15px; color: var(--text-secondary); }
.compact .banner-subtitle { font-size: 13px; }
.banner-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 4px; }
.chip { font-size: 10px; padding: 1px 8px; border: 1px solid var(--border); border-radius: 999px; color: var(--text-secondary); white-space: nowrap; }
.chip-accent { color: var(--accent); border-color: rgba(208, 152, 92, 0.35); }
.status-alive, .status-active { color: var(--green); }
.status-dead, .status-disbanded, .status-ruined { color: var(--red); }
.status-missing, .status-unknown, .status-hidden { color: var(--purple); }
.status-contested, .status-secret, .status-rising { color: var(--blue); }
/* below the layout's floating bar (Quill sits top-right) */
.banner-actions { position: absolute; top: calc(var(--pad-y, 28px) + var(--floating-bar, 0px)); right: var(--pad-x, 32px); display: flex; align-items: center; gap: 14px; }
@media (max-width: 600px) {
  .banner:not(.compact) .banner-text { margin-left: 8px; }
}
</style>
