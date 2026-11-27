<script setup lang="ts">
import type { TokenCrop } from '~/server/utils/db'
import { stripBackground } from '~/utils/tokenCrop'
import { ENTITY_TYPE_ICONS } from '~/types/entities'

// A .ui-art-strip that frames token art on the saved crop, the way the entity list rows do: it measures itself and
// puts the token centre at faceX/faceY. Without art it shows the entity type icon, or the initials when no type is given.
const props = withDefaults(defineProps<{
  image?: { url: string; crop?: TokenCrop | null } | null
  initials?: string
  entityType?: string
  faceX?: number
  faceY?: number
}>(), { image: null, initials: '', faceX: 0.3, faceY: 0.5 })

const icon = computed(() => (props.entityType ? ENTITY_TYPE_ICONS[props.entityType] : undefined))
const root = ref<HTMLElement | null>(null)
const size = ref({ w: 0, h: 0 })
let ro: ResizeObserver | undefined
onMounted(() => {
  if (!root.value || typeof ResizeObserver === 'undefined') return
  ro = new ResizeObserver(([entry]) => { size.value = { w: entry!.contentRect.width, h: entry!.contentRect.height } })
  ro.observe(root.value)
})
onBeforeUnmount(() => ro?.disconnect())

const style = computed(() => {
  const img = props.image
  if (!img?.url) return {}
  const { w, h } = size.value
  const bg = w && h
    ? stripBackground(img.crop ?? null, w, h, 'center 25%', props.faceX, props.faceY)
    : { backgroundSize: 'cover', backgroundPosition: 'center 25%' }
  return { backgroundImage: `url("${img.url}")`, ...bg }
})
</script>

<template>
  <div ref="root" class="ui-art-strip" :class="{ 'no-art': !image?.url }" :style="style" aria-hidden="true">
    <span v-if="!image?.url && icon" class="ui-art-initials ui-art-icon"><component :is="icon" /></span>
    <span v-else-if="!image?.url && initials" class="ui-art-initials">{{ initials }}</span>
  </div>
</template>
