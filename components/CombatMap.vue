<script setup lang="ts">
import type { Combatant } from '~/server/utils/db'
import { combatantLabel } from '~/utils/combatLabel'
import { insideRect, isTap, pointToFraction } from '~/utils/mapPoint'

const props = defineProps<{ image: string; combatants: Combatant[] }>()
const emit = defineEmits<{
  move: [id: number, x: number, y: number]
  unplace: [id: number]
}>()

const box = ref<HTMLElement>()
const tray = ref<HTMLElement>()
const img = ref<HTMLImageElement>()
const aspect = ref(0) // 0 until the current image has loaded
const TOKEN_RADIUS = 26
// Pointer position while dragging; the token follows it as a fixed-position ghost.
// sx/sy: pointerdown point (tap detection); ox/oy: pointer minus token centre at pointerdown.
const drag = ref<{ id: number; pointerId: number; x: number; y: number; sx: number; sy: number; ox: number; oy: number } | null>(null)

const placed = computed(() => props.combatants.filter(c => c.mapX !== null && c.mapY !== null))
const unplaced = computed(() => props.combatants.filter(c => c.mapX === null || c.mapY === null))
const label = (c: Combatant) => combatantLabel(c, props.combatants)
const dragged = computed(() => props.combatants.find(c => c.id === drag.value?.id))

function syncAspect() {
  const el = img.value
  if (el?.complete && el.naturalWidth && el.naturalHeight) aspect.value = el.naturalWidth / el.naturalHeight
}
onMounted(syncAspect)
watch(() => props.image, () => { aspect.value = 0; drag.value = null; nextTick(syncAspect) })

function start(c: Combatant, event: PointerEvent) {
  if (c.currentHp <= 0 || event.button !== 0 || drag.value || !aspect.value) return
  const el = event.currentTarget as HTMLElement
  el.setPointerCapture?.(event.pointerId)
  const r = el.getBoundingClientRect()
  drag.value = {
    id: c.id, pointerId: event.pointerId, x: event.clientX, y: event.clientY, sx: event.clientX, sy: event.clientY,
    ox: event.clientX - (r.left + r.width / 2), oy: event.clientY - (r.top + r.height / 2),
  }
}
function move(event: PointerEvent) {
  if (drag.value?.pointerId === event.pointerId) drag.value = { ...drag.value, x: event.clientX, y: event.clientY }
}
// S5 seam: before the map/tray checks below, hit-test the other tokens at (clientX, clientY)
// and emit `attack { attackerId, targetId }` for an opposing standing token instead of moving.
function end(c: Combatant, event: PointerEvent) {
  const d = drag.value
  if (!d || d.id !== c.id || d.pointerId !== event.pointerId) return
  drag.value = null
  if (!aspect.value) return
  if (isTap(d.sx, d.sy, event.clientX, event.clientY)) return // S5: tap selects
  // Token centre, not the pointer, decides where it lands.
  const x = event.clientX - d.ox
  const y = event.clientY - d.oy
  const boxRect = box.value?.getBoundingClientRect()
  const trayRect = tray.value?.getBoundingClientRect()
  if (boxRect && insideRect(x, y, boxRect, TOKEN_RADIUS)) {
    const p = pointToFraction(x, y, boxRect)
    emit('move', c.id, p.x, p.y)
  } else if (trayRect && insideRect(event.clientX, event.clientY, trayRect) && c.mapX !== null) emit('unplace', c.id)
}
function lost(event: PointerEvent) {
  if (drag.value?.pointerId === event.pointerId) drag.value = null
}
</script>

<template>
  <div class="combat-map">
    <div ref="box" class="map-box" :style="{ aspectRatio: String(aspect || 16 / 9), width: `min(100%, calc(70vh * ${aspect || 16 / 9}))` }">
      <img ref="img" :src="image" alt="Combat map" draggable="false" @load="syncAspect" @error="aspect = 0">
      <button
        v-for="c in aspect ? placed : []"
        :key="c.id"
        type="button"
        class="token"
        :class="[c.isPlayer ? 'pc' : 'adversary', { down: c.currentHp <= 0, dragging: drag?.id === c.id }]"
        :style="{ left: `${(c.mapX ?? 0) * 100}%`, top: `${(c.mapY ?? 0) * 100}%` }"
        :aria-label="label(c)"
        :data-token="c.id"
        @pointerdown="start(c, $event)"
        @pointermove="move"
        @pointerup="end(c, $event)"
        @pointercancel="lost"
        @lostpointercapture="lost"
      >{{ label(c) }}</button>
    </div>
    <div ref="tray" class="tray" aria-label="Unplaced tokens">
      <span class="tray-title">Tray</span>
      <button
        v-for="c in unplaced"
        :key="c.id"
        type="button"
        class="token"
        :class="[c.isPlayer ? 'pc' : 'adversary', { down: c.currentHp <= 0, dragging: drag?.id === c.id }]"
        :aria-label="label(c)"
        :data-token="c.id"
        @pointerdown="start(c, $event)"
        @pointermove="move"
        @pointerup="end(c, $event)"
        @pointercancel="lost"
        @lostpointercapture="lost"
      >{{ label(c) }}</button>
    </div>
    <div v-if="drag && dragged" class="token ghost" :class="dragged.isPlayer ? 'pc' : 'adversary'" :style="{ left: `${drag.x - drag.ox}px`, top: `${drag.y - drag.oy}px` }">{{ label(dragged) }}</div>
  </div>
</template>

<style scoped>
.combat-map { display: flex; gap: 16px; align-items: stretch; }
.map-box { align-self: flex-start; position: relative; flex: 0 1 auto; overflow: hidden; background: var(--bg-primary); }
.map-box img { width: 100%; height: 100%; display: block; user-select: none; pointer-events: none; }
.tray { flex: 1 1 140px; min-width: 120px; display: flex; flex-wrap: wrap; gap: 8px; align-content: flex-start; min-height: 120px; padding: 8px; border-left: 1px solid var(--border); }
.tray-title { width: 100%; font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: var(--text-muted); }
.token {
  width: 52px; height: 52px; border-radius: 50%; padding: 2px; border: 2px solid; font-size: 10px; line-height: 1.1;
  overflow: hidden; display: flex; align-items: center; justify-content: center; text-align: center;
  touch-action: none; cursor: grab; user-select: none; color: var(--text-primary);
}
.token.pc { background: var(--accent-bg); border-color: var(--accent); }
.token.adversary { background: var(--red-bg); border-color: var(--red); }
.map-box .token { position: absolute; transform: translate(-50%, -50%); }
.token.dragging { opacity: 0.35; }
.token.down { filter: grayscale(1); opacity: 0.5; cursor: default; }
.ghost { position: fixed; transform: translate(-50%, -50%); pointer-events: none; z-index: 50; }
</style>
