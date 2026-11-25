<script setup lang="ts">
import { RotateCcw } from '@lucide/vue'
import type { TokenCrop } from '~/server/utils/db'
import { clampCrop, cropToBackground, panCrop } from '~/utils/tokenCrop'

const props = defineProps<{ ownerType: string; ownerRef: string }>()

const FRAME = 220
const PAD = 40 // dimmed overview around the disc
const filename = ref<string | null>(null)
const crop = ref<TokenCrop | null>(null)
const aspect = ref(1)
const error = ref('')
const aspectKnown = ref(false)
const url = computed(() => filename.value ? `/api/table/images/${filename.value}` : '')
const current = computed<TokenCrop>(() => crop.value ?? { x: 0.5, y: 0.5, zoom: 1, aspect: aspect.value })
const bg = computed(() => ({ backgroundImage: `url(${url.value})`, ...cropToBackground(crop.value) }))

// Whole image at the crop's scale (disc = FRAME px), centred so the crop centre sits on the frame centre; shown dimmed around the disc.
const ghost = computed(() => {
  const c = current.value
  const kx = c.aspect >= 1 ? c.zoom * c.aspect : c.zoom
  const ky = c.aspect >= 1 ? c.zoom : c.zoom / c.aspect
  return {
    backgroundImage: `url("${url.value}")`,
    backgroundSize: `${kx * FRAME}px ${ky * FRAME}px`,
    backgroundPosition: `${PAD + FRAME / 2 - c.x * kx * FRAME}px ${PAD + FRAME / 2 - c.y * ky * FRAME}px`,
  }
})

async function load() {
  aspectKnown.value = false
  error.value = ''
  try {
    const r = await $fetch<{ filename: string | null; crop: TokenCrop | null }>('/api/table/images', {
      query: { ownerType: props.ownerType, ownerRef: props.ownerRef },
    })
    filename.value = r.filename
    crop.value = r.crop
    if (r.crop) aspect.value = r.crop.aspect
  } catch {
    filename.value = null
    error.value = 'Could not load the token image.'
  }
}
onMounted(load)
watch(() => [props.ownerType, props.ownerRef], load)

function onImgLoad(e: Event) {
  const img = e.target as HTMLImageElement
  if (!img.naturalWidth || !img.naturalHeight) return
  aspect.value = img.naturalWidth / img.naturalHeight
  aspectKnown.value = true
  if (crop.value && Math.abs(crop.value.aspect - aspect.value) > 1e-9) {
    crop.value = clampCrop({ ...crop.value, aspect: aspect.value })
    save(crop.value)
  }
}

async function save(next: TokenCrop | null) {
  error.value = ''
  try {
    await $fetch('/api/table/images/crop', {
      method: 'PATCH',
      body: { ownerType: props.ownerType, ownerRef: props.ownerRef, crop: next },
    })
  } catch { error.value = 'Could not save the crop.' }
}

let drag: { id: number; x: number; y: number; moved: boolean } | null = null
function down(e: PointerEvent) {
  if (!aspectKnown.value || e.button !== 0 || drag) return
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false }
  ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
}
function move(e: PointerEvent) {
  if (!drag || e.pointerId !== drag.id) return
  const dx = e.clientX - drag.x
  const dy = e.clientY - drag.y
  if (!dx && !dy) return
  drag.moved = true
  crop.value = panCrop(current.value, dx, dy, FRAME)
  drag.x = e.clientX
  drag.y = e.clientY
}
function up(e: PointerEvent) {
  if (!drag || e.pointerId !== drag.id) return
  const moved = drag.moved
  drag = null
  if (moved && crop.value) save(crop.value)
}
function lost() { drag = null }
function zoom(e: Event) {
  if (!aspectKnown.value) return
  crop.value = clampCrop({ ...current.value, zoom: Number((e.target as HTMLInputElement).value) })
}
function commitZoom() {
  if (aspectKnown.value && crop.value) save(crop.value)
}
function reset() {
  crop.value = null
  save(null)
}
</script>

<template>
  <div v-if="filename || error" class="tic">
    <img v-if="filename" :key="filename" :src="url" class="tic-probe" alt="" @load="onImgLoad" />
    <div v-if="filename" class="tic-frame" :class="{ disabled: !aspectKnown }" :style="{ width: `${FRAME}px`, height: `${FRAME}px` }" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up" @lostpointercapture="lost">
      <div class="tic-ghost" :style="ghost" />
      <div class="tic-disc" :style="bg" />
    </div>
    <div v-if="filename" class="tic-side">
      <input type="range" class="tic-zoom" min="1" max="4" step="0.01" :value="current.zoom" aria-label="Zoom" :aria-valuetext="`${current.zoom.toFixed(1)}×`" :disabled="!aspectKnown" @input="zoom" @change="commitZoom" />
      <div class="tic-preview" :style="bg" />
      <button type="button" class="tic-reset" @click="reset"><RotateCcw :size="12" /> Reset</button>
    </div>
    <span v-if="error" class="tic-error">{{ error }}</span>
  </div>
</template>

<style scoped>
.tic { display: flex; gap: 20px; align-items: flex-start; flex-wrap: wrap; }
.tic-probe { display: none; }
.tic-frame { position: relative; margin: 40px; cursor: grab; touch-action: none; user-select: none; }
.tic-ghost, .tic-disc, .tic-preview { background-repeat: no-repeat; }
.tic-ghost { position: absolute; inset: -40px; opacity: 0.3; }
.tic-disc { position: absolute; inset: 0; border-radius: 50%; box-shadow: 0 0 0 1px var(--accent); }
.tic-side { display: flex; flex-direction: column; gap: 10px; align-items: flex-start; }
.tic-zoom { width: 160px; accent-color: var(--accent); }
.tic-preview { width: 52px; height: 52px; border-radius: 50%; border: 1px solid var(--accent-border); }
.tic-reset { display: inline-flex; align-items: center; gap: 5px; background: none; border: none; color: var(--text-muted); font-size: 12px; padding: 0; cursor: pointer; }
.tic-reset:hover { color: var(--accent); }
.tic-frame.disabled { opacity: 0.5; cursor: default; }
.tic-error { color: var(--red); font-size: 12px; }
</style>
