<script setup lang="ts">
import type { Combatant, SessionMapToken } from '~/server/utils/db'
import { combatantLabel } from '~/utils/combatLabel'
import { tokenInitials } from '~/utils/tokenInitials'
import { tokenBackground } from '~/utils/tokenCrop'
import type { TokenImage } from '~/server/utils/tableTokens'
import { canTarget, isDown } from '~/utils/combatTarget'
import { hitToken, insideRect, isTap, pointToFraction } from '~/utils/mapPoint'
import { tokenConditions } from '~/utils/tokenConditions'
import { Link, Plus, ShieldOff, X } from '@lucide/vue'

const props = withDefaults(defineProps<{
  image: string
  combatants: Combatant[]
  selectedId?: number | null
  tokenImages?: Record<number, TokenImage>
  mapTokens?: SessionMapToken[]
  mapTokenImages?: Record<number, TokenImage>
}>(), {
  mapTokens: () => [],
  mapTokenImages: () => ({}),
})

// Picture disc: the image as background (the side colour stays as the ring via .pic); undefined without an image.
const picOf = (c: Combatant) => props.tokenImages?.[c.id]
const npcPicOf = (t: SessionMapToken) => props.mapTokenImages?.[t.id]
const condOf = (c: Combatant) => tokenConditions(c.conditions ?? '')
const emit = defineEmits<{
  move: [id: number, x: number, y: number]
  unplace: [id: number]
  select: [id: number]
  attack: [pair: { attackerId: number; targetId: number }]
  'add-npc': [npc: { slug: string; name: string }]
  'move-npc': [id: number, x: number, y: number]
  'unplace-npc': [id: number]
  'remove-npc': [id: number]
  'open-npc': [slug: string]
}>()

const box = ref<HTMLElement>()
const tray = ref<HTMLElement>()
const img = ref<HTMLImageElement>()
const aspect = ref(0) // 0 until the current image has loaded
const failed = ref(false)
const npcPickerOpen = ref(false)
const TOKEN_RADIUS = 26
// Pointer position while dragging; the token follows it as a fixed-position ghost.
// sx/sy: pointerdown point (tap detection); ox/oy: pointer minus token centre at pointerdown.
const drag = ref<{ kind: 'combatant' | 'npc'; id: number; pointerId: number; x: number; y: number; sx: number; sy: number; ox: number; oy: number } | null>(null)

const placed = computed(() => props.combatants.filter(c => c.mapX !== null && c.mapY !== null))
const unplaced = computed(() => props.combatants.filter(c => c.mapX === null || c.mapY === null))
const placedNpcs = computed(() => props.mapTokens.filter(t => t.mapX !== null && t.mapY !== null))
const unplacedNpcs = computed(() => props.mapTokens.filter(t => t.mapX === null || t.mapY === null))

const label = (c: Combatant) => combatantLabel(c, props.combatants)
const npcNameList = computed(() => props.mapTokens.map(t => ({ id: t.id, name: t.label })))
const npcLabel = (t: SessionMapToken) => combatantLabel({ id: t.id, name: t.label }, npcNameList.value)

const dragged = computed(() => drag.value?.kind === 'combatant' ? props.combatants.find(c => c.id === drag.value?.id) : undefined)
const draggedNpc = computed(() => drag.value?.kind === 'npc' ? props.mapTokens.find(t => t.id === drag.value?.id) : undefined)
const unplacedCount = computed(() => unplaced.value.length + unplacedNpcs.value.length)
const draggingPlaced = computed(() => {
  if (!drag.value) return false
  if (drag.value.kind === 'combatant') {
    const c = dragged.value
    return !!c && !isDown(c) && c.mapX !== null && c.mapY !== null
  }
  const t = draggedNpc.value
  return !!t && t.mapX !== null && t.mapY !== null
})
function onTrayWheel(event: WheelEvent) {
  const el = event.currentTarget as HTMLElement | null
  if (!el || el.scrollWidth <= el.clientWidth) return
  if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
    el.scrollLeft += event.deltaY
    event.preventDefault()
  }
}
const pct = (cur: number, max: number) => `${max > 0 ? Math.min(100, Math.max(0, (cur / max) * 100)) : 0}%`
// While dragging: valid attack targets are highlighted, every other placed token is dimmed.
const targetState = (c: Combatant) => !drag.value || drag.value.kind !== 'combatant' || drag.value.id === c.id || !dragged.value || isDown(dragged.value) ? '' : canTarget(dragged.value, c) ? 'valid-target' : 'dim'

function syncAspect() {
  const el = img.value
  if (el?.complete && el.naturalWidth && el.naturalHeight) { aspect.value = el.naturalWidth / el.naturalHeight; failed.value = false }
}
onMounted(syncAspect)
watch(() => props.image, () => { aspect.value = 0; failed.value = false; drag.value = null; nextTick(syncAspect) })

function pickNpc(entity: { entitySlug: string; name: string }) {
  npcPickerOpen.value = false
  emit('add-npc', { slug: entity.entitySlug, name: entity.name })
}

function beginPointerDrag(kind: 'combatant' | 'npc', id: number, event: PointerEvent) {
  if (event.button !== 0 || drag.value || !aspect.value) return
  const el = event.currentTarget as HTMLElement
  el.setPointerCapture?.(event.pointerId)
  const r = el.getBoundingClientRect()
  drag.value = {
    kind, id, pointerId: event.pointerId, x: event.clientX, y: event.clientY, sx: event.clientX, sy: event.clientY,
    ox: event.clientX - (r.left + r.width / 2), oy: event.clientY - (r.top + r.height / 2),
  }
}

function start(c: Combatant, event: PointerEvent) {
  beginPointerDrag('combatant', c.id, event)
}
function startNpc(t: SessionMapToken, event: PointerEvent) {
  beginPointerDrag('npc', t.id, event)
}
function move(event: PointerEvent) {
  if (drag.value?.pointerId === event.pointerId) drag.value = { ...drag.value, x: event.clientX, y: event.clientY }
}

function finishPointerDrag(kind: 'combatant' | 'npc', id: number, event: PointerEvent) {
  const d = drag.value
  if (!d || d.kind !== kind || d.id !== id || d.pointerId !== event.pointerId) return null
  drag.value = null
  if (!aspect.value) return null
  return d
}

function end(c: Combatant, event: PointerEvent) {
  const d = finishPointerDrag('combatant', c.id, event)
  if (!d) return
  if (isTap(d.sx, d.sy, event.clientX, event.clientY)) { emit('select', c.id); return }
  if (isDown(c)) return // defeated tokens can be selected but not moved
  // Token centre, not the pointer, decides where it lands.
  const x = event.clientX - d.ox
  const y = event.clientY - d.oy
  const boxRect = box.value?.getBoundingClientRect()
  const trayRect = tray.value?.getBoundingClientRect()
  if (boxRect) {
    // Dropped on another token: attack if it is an opposing standing one, otherwise do nothing (no move).
    const centres = placed.value.filter(o => o.id !== c.id).map(o => ({ id: o.id, x: boxRect.left + o.mapX! * boxRect.width, y: boxRect.top + o.mapY! * boxRect.height }))
    // Valid targets first, so an ally or downed token overlapping an adversary can't swallow the attack.
    const target = hitToken(x, y, centres.filter(o => canTarget(c, props.combatants.find(t => t.id === o.id)!)), TOKEN_RADIUS)
    if (target !== null) { emit('attack', { attackerId: c.id, targetId: target }); return }
    if (hitToken(x, y, centres, TOKEN_RADIUS) !== null) return
  }
  if (boxRect && insideRect(x, y, boxRect, TOKEN_RADIUS)) {
    const p = pointToFraction(x, y, boxRect)
    emit('move', c.id, p.x, p.y)
  } else if (trayRect && insideRect(event.clientX, event.clientY, trayRect) && c.mapX !== null) emit('unplace', c.id)
}

function endNpc(t: SessionMapToken, event: PointerEvent) {
  const d = finishPointerDrag('npc', t.id, event)
  if (!d) return
  if (isTap(d.sx, d.sy, event.clientX, event.clientY)) { emit('open-npc', t.entitySlug); return }
  const x = event.clientX - d.ox
  const y = event.clientY - d.oy
  const boxRect = box.value?.getBoundingClientRect()
  const trayRect = tray.value?.getBoundingClientRect()
  if (boxRect && insideRect(x, y, boxRect, TOKEN_RADIUS)) {
    const p = pointToFraction(x, y, boxRect)
    emit('move-npc', t.id, p.x, p.y)
  } else if (trayRect && insideRect(event.clientX, event.clientY, trayRect) && t.mapX !== null) {
    emit('unplace-npc', t.id)
  }
}

function lost(event: PointerEvent) {
  if (drag.value?.pointerId === event.pointerId) drag.value = null
}
</script>

<template>
  <div class="combat-map">
    <div ref="box" class="map-box" :style="{ aspectRatio: String(aspect || 16 / 9), width: `min(100%, calc(70vh * ${aspect || 16 / 9}))` }">
      <img ref="img" :src="image" alt="Combat map" draggable="false" @load="syncAspect" @error="aspect = 0; failed = true">
      <p v-if="failed" class="map-failed">Map image failed to load</p>
      <span
        v-for="c in aspect ? placed : []"
        :key="`c-${c.id}`"
        class="token-wrap"
        :class="['in-map', targetState(c), { 'cond-hidden': condOf(c).hidden }]"
        :style="{ left: `${(c.mapX ?? 0) * 100}%`, top: `${(c.mapY ?? 0) * 100}%` }"
      >
        <button
          type="button"
          class="token"
          :class="[c.isPlayer ? 'pc' : 'adversary', { pic: !!picOf(c), down: isDown(c), dragging: drag?.kind === 'combatant' && drag?.id === c.id, selected: selectedId === c.id }]"
          :style="tokenBackground(picOf(c))"
          :aria-label="label(c)"
          :title="label(c)"
          :data-token="c.id"
          @pointerdown="start(c, $event)"
          @pointermove="move"
          @pointerup="end(c, $event)"
          @pointercancel="lost"
          @lostpointercapture="lost"
        >{{ picOf(c) ? '' : tokenInitials(label(c)) }}</button>
        <span v-if="condOf(c).marks.length" class="cond-badges" :title="condOf(c).marks.map(m => m.label).join(', ')">
          <span v-for="m in condOf(c).marks" :key="m.label" class="cond-badge" :class="m.key" :aria-label="m.label">
            <Link v-if="m.key === 'restrained'" :size="10" /><ShieldOff v-else-if="m.key === 'vulnerable'" :size="10" /><template v-else>{{ m.label[0] }}</template>
          </span>
        </span>
        <span class="bar hp"><i :style="{ width: pct(c.currentHp, c.maxHp) }" /></span>
        <span class="bar stress"><i :style="{ width: pct(c.currentStress, c.maxStress) }" /></span>
      </span>
      <span
        v-for="t in aspect ? placedNpcs : []"
        :key="`npc-${t.id}`"
        class="token-wrap in-map"
        :class="{ dim: drag?.kind === 'combatant' }"
        :style="{ left: `${(t.mapX ?? 0) * 100}%`, top: `${(t.mapY ?? 0) * 100}%` }"
      >
        <button
          type="button"
          class="token npc"
          :class="{ pic: !!npcPicOf(t), dragging: drag?.kind === 'npc' && drag?.id === t.id }"
          :style="tokenBackground(npcPicOf(t))"
          :aria-label="npcLabel(t)"
          :title="npcLabel(t)"
          :data-npc-token="t.id"
          @pointerdown="startNpc(t, $event)"
          @pointermove="move"
          @pointerup="endNpc(t, $event)"
          @pointercancel="lost"
          @lostpointercapture="lost"
        >{{ npcPicOf(t) ? '' : tokenInitials(npcLabel(t)) }}</button>
      </span>
    </div>
    <div ref="tray" class="tray" :class="{ empty: unplacedCount === 0, 'drop-ready': draggingPlaced }" aria-label="Unplaced tokens">
      <div class="tray-head">
        <div class="tray-title-group">
          <span class="tray-title ui-label">Tray</span>
          <span v-if="unplacedCount" class="tray-count">{{ unplacedCount }}</span>
          <span v-if="draggingPlaced" class="tray-hint">Drop here to unplace</span>
          <span v-else-if="!unplacedCount" class="tray-hint">All placed</span>
        </div>
        <button type="button" class="ui-text-btn add-npc-btn" @click="npcPickerOpen = true">
          <Plus :size="12" /> Add NPC
        </button>
      </div>
      <div v-if="unplacedCount" class="tray-strip" @wheel="onTrayWheel">
        <span
          v-for="c in unplaced"
          :key="`c-${c.id}`"
          class="token-wrap"
          :class="{ 'cond-hidden': condOf(c).hidden }"
        >
          <button
            type="button"
            class="token"
            :class="[c.isPlayer ? 'pc' : 'adversary', { pic: !!picOf(c), down: isDown(c), dragging: drag?.kind === 'combatant' && drag?.id === c.id, selected: selectedId === c.id }]"
            :style="tokenBackground(picOf(c))"
            :aria-label="label(c)"
            :title="label(c)"
            :data-token="c.id"
            @pointerdown="start(c, $event)"
            @pointermove="move"
            @pointerup="end(c, $event)"
            @pointercancel="lost"
            @lostpointercapture="lost"
          >{{ picOf(c) ? '' : tokenInitials(label(c)) }}</button>
          <span v-if="condOf(c).marks.length" class="cond-badges" :title="condOf(c).marks.map(m => m.label).join(', ')">
            <span v-for="m in condOf(c).marks" :key="m.label" class="cond-badge" :class="m.key" :aria-label="m.label">
              <Link v-if="m.key === 'restrained'" :size="10" /><ShieldOff v-else-if="m.key === 'vulnerable'" :size="10" /><template v-else>{{ m.label[0] }}</template>
            </span>
          </span>
          <span class="bar hp"><i :style="{ width: pct(c.currentHp, c.maxHp) }" /></span>
          <span class="bar stress"><i :style="{ width: pct(c.currentStress, c.maxStress) }" /></span>
        </span>
        <span
          v-for="t in unplacedNpcs"
          :key="`npc-${t.id}`"
          class="token-wrap npc-tray-item"
        >
          <button
            type="button"
            class="token npc"
            :class="{ pic: !!npcPicOf(t), dragging: drag?.kind === 'npc' && drag?.id === t.id }"
            :style="tokenBackground(npcPicOf(t))"
            :aria-label="npcLabel(t)"
            :title="npcLabel(t)"
            :data-npc-token="t.id"
            @pointerdown="startNpc(t, $event)"
            @pointermove="move"
            @pointerup="endNpc(t, $event)"
            @pointercancel="lost"
            @lostpointercapture="lost"
          >{{ npcPicOf(t) ? '' : tokenInitials(npcLabel(t)) }}</button>
          <button
            type="button"
            class="npc-remove"
            :aria-label="`Remove ${npcLabel(t)}`"
            :title="`Remove ${npcLabel(t)}`"
            @click.stop="emit('remove-npc', t.id)"
          ><X :size="10" /></button>
        </span>
      </div>
    </div>
    <div v-if="drag && dragged && !isDown(dragged)" class="token ghost" :class="[dragged.isPlayer ? 'pc' : 'adversary', { pic: !!picOf(dragged) }]" :style="{ ...tokenBackground(picOf(dragged)), left: `${drag.x - drag.ox}px`, top: `${drag.y - drag.oy}px` }">{{ picOf(dragged) ? '' : tokenInitials(label(dragged)) }}</div>
    <div v-if="drag && draggedNpc" class="token ghost npc" :class="{ pic: !!npcPicOf(draggedNpc) }" :style="{ ...tokenBackground(npcPicOf(draggedNpc)), left: `${drag.x - drag.ox}px`, top: `${drag.y - drag.oy}px` }">{{ npcPicOf(draggedNpc) ? '' : tokenInitials(npcLabel(draggedNpc)) }}</div>
    <EntityPickerPopover :visible="npcPickerOpen" :entity-types="['npc']" label="Add NPC token to map" @select="pickNpc" @close="npcPickerOpen = false" />
  </div>
</template>

<style scoped>
.combat-map { display: flex; flex-direction: column; gap: 10px; align-items: stretch; }
.map-box { align-self: flex-start; position: relative; flex: 0 0 auto; overflow: hidden; background: var(--bg-primary); }
.map-box img { width: 100%; height: 100%; display: block; user-select: none; pointer-events: none; }
.tray {
  display: flex; flex-direction: column; gap: 4px; min-width: 0;
  padding: 6px 10px; border: 1px solid var(--border); border-radius: var(--radius-md); background: var(--bg-secondary);
  transition: border-color var(--transition-fast), background var(--transition-fast);
}
.tray.drop-ready { border-style: dashed; border-color: var(--accent-line-strong); background: var(--accent-bg); }
.map-failed { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; margin: 0; font-size: 12px; color: var(--text-muted); }
.tray-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.tray-title-group { display: flex; align-items: center; gap: 6px; min-width: 0; }
.tray-count { font-size: 10px; line-height: 1; padding: 2px 6px; border-radius: 999px; border: 1px solid var(--border); color: var(--text-secondary); }
.tray-hint { font-size: 11px; color: var(--text-muted); }
.tray.drop-ready .tray-hint { color: var(--accent); }
.add-npc-btn { font-size: 11px; flex-shrink: 0; }
.add-npc-btn:hover { color: var(--accent); }
.tray-strip {
  display: flex; flex-wrap: nowrap; gap: 10px; align-items: flex-start;
  overflow-x: auto; overflow-y: hidden; padding: 6px 4px 4px; scrollbar-width: thin;
}
.tray .token-wrap { width: 42px; flex: 0 0 auto; }
.tray .token { width: 42px; height: 42px; font-size: 12px; }
.tray .bar { width: 36px; }
.token {
  width: 52px; height: 52px; border-radius: 50%; padding: 2px; border: 2px solid rgba(0, 0, 0, 0.7); font-size: 14px; font-weight: 700; line-height: 1;
  --tk-shadow: 0 1px 4px rgba(0, 0, 0, 0.6); box-shadow: var(--tk-shadow);
  overflow: hidden; display: flex; align-items: center; justify-content: center; text-align: center;
  touch-action: none; cursor: grab; user-select: none; color: #0d0d12;
}
.token.pc { background: var(--accent); }
.token.adversary { background: var(--red); }
.token.npc { background: var(--entity-npc, #5a96b8); }
.token.pic { padding: 0; border-width: 3px; background-color: #0d0d12; }
.token.pic.pc { border-color: var(--accent); }
.token.pic.adversary { border-color: var(--red); }
.token.pic.npc { border-color: var(--entity-npc, #5a96b8); }
.token.down.pic { opacity: 1; }
.token.down.pic::before { content: ''; position: absolute; inset: 0; background: rgba(0, 0, 0, 0.45); } /* darkens the picture only; the ✕ (::after) stays white */
.token-wrap { position: relative; display: flex; flex-direction: column; align-items: center; gap: 2px; width: 52px; }
.token-wrap.in-map { position: absolute; transform: translate(-50%, -26px); }
.token-wrap.dim { opacity: 0.35; }
.npc-remove {
  position: absolute; top: -4px; right: -4px; width: 16px; height: 16px; border-radius: 50%;
  display: inline-flex; align-items: center; justify-content: center; padding: 0;
  background: var(--bg-secondary); border: 1px solid var(--border); color: var(--text-muted); cursor: pointer;
}
.npc-remove:hover { color: var(--red); border-color: var(--red); }
/* conditions: Hidden fades the token, the rest are badges on its top-right */
.token-wrap.cond-hidden .token { opacity: .45; }
.cond-badges { position: absolute; top: -4px; right: -8px; display: flex; flex-direction: column; gap: 2px; z-index: 1; pointer-events: none; }
.cond-badge { width: 16px; height: 16px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 9px; font-weight: 700; color: #fff; background: var(--purple); border: 1px solid #0d0d12; box-shadow: 0 1px 3px rgba(0, 0, 0, .6); }
.cond-badge.vulnerable { background: var(--red); }
.token-wrap.valid-target .token { box-shadow: var(--tk-shadow), 0 0 0 2px #0d0d12, 0 0 0 4px var(--accent-hover), 0 0 12px var(--accent-hover); }
.token.selected { box-shadow: var(--tk-shadow), 0 0 0 2px #0d0d12, 0 0 0 4px #fff; }
.bar { display: block; width: 44px; height: 4px; background: rgba(0, 0, 0, 0.75); border: 1px solid rgba(0, 0, 0, 0.75); box-sizing: content-box; }
.bar i { display: block; height: 100%; }
.bar.hp i { background: var(--green); }
.bar.stress i { background: var(--blue); }
.token { position: relative; flex: none; }
.token.dragging { opacity: 0.35; }
.token.down { filter: grayscale(1); opacity: 0.6; cursor: default; }
.token.down::after { content: '✕'; position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font-size: 28px; font-weight: 700; color: #fff; text-shadow: 0 0 3px #000, 0 0 1px #000; }
.ghost { position: fixed; transform: translate(-50%, -50%); pointer-events: none; z-index: 50; }
</style>
