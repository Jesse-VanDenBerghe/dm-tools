<script setup lang="ts">
import type { TableToken } from '~/server/utils/tableTokens'
import { Link, ShieldOff } from '@lucide/vue'

definePageMeta({ layout: false })

const id = useRoute().params.id
const { data, refresh } = await useFetch<{
  fear: number
  image: string | null
  map: { image: string; tokens: TableToken[] } | null
  reveal: { url: string; label: string; ownerType: string; ownerRef: string } | null
  countdowns: { id: number; label: string | null; current: number; max: number; visibility: 'mystery' | 'shown' }[]
}>(`/api/table/${id}/state`)

// Two stacked layers; `front` is the visible one. New image preloads into the hidden layer, then we flip.
const layers = ref<(string | null)[]>([data.value?.image ?? null, null])
const front = ref(0)
let target = data.value?.image ?? null
watch(() => data.value?.image ?? null, (url) => {
  if (url === target) return
  target = url
  if (!url) { front.value = -1; return } // both layers hidden: fades to the dark background
  const show = () => {
    if (target !== url) return // superseded by a newer change
    const next = front.value === 0 ? 1 : 0
    layers.value[next] = url
    front.value = next
  }
  const img = new Image()
  img.onload = img.onerror = show
  img.src = url
})
// Map aspect ratio comes from the loaded image; tokens wait for it so they never sit on a wrong-shaped box.
const ratio = ref(0)
const mapFailed = ref(false)
const mapImg = ref<HTMLImageElement | null>(null)
const readRatio = () => {
  const i = mapImg.value
  if (i?.complete && i.naturalHeight) ratio.value = i.naturalWidth / i.naturalHeight
}
// An already-cached/hydrated image never fires @load, so check `complete` after each image change.
watch(() => data.value?.map?.image, async () => { ratio.value = 0; mapFailed.value = false; await nextTick(); readRatio() })
onMounted(readRatio)
let es: EventSource | undefined
let timer: ReturnType<typeof setTimeout> | undefined
onMounted(() => {
  es = new EventSource(`/api/table/${id}/stream`) // auto-reconnects; first message resyncs
  es.onmessage = () => {
    clearTimeout(timer)
    timer = setTimeout(refresh, 100) // coalesce bursts
  }
})
onBeforeUnmount(() => { es?.close(); clearTimeout(timer) })
</script>

<template>
  <div v-if="data" class="table">
    <div v-for="n in 2" :key="n" class="layer" :class="{ show: front === n - 1 }"
      :style="{ backgroundImage: layers[n - 1] ? `url(${layers[n - 1]})` : 'none' }" />
    <Transition name="map">
      <div v-if="data.map && !mapFailed" class="stage">
        <!-- Box = largest box of the image's aspect ratio that fits the viewport (CSS only, no JS geometry). -->
        <div class="mapbox" :style="{ '--ratio': ratio || 1, opacity: ratio ? 1 : 0 }">
          <img ref="mapImg" :src="data.map.image" alt="" @load="readRatio" @error="mapFailed = true">
          <template v-if="ratio">
            <span v-for="t in data.map.tokens" :key="t.id" class="token" :class="[t.side, { down: t.down, 'cond-hidden': tokenConditions(t.conditions ?? []).hidden }]"
              :style="{ left: `${t.x * 100}%`, top: `${t.y * 100}%` }">
              <span class="disc" :class="{ pic: t.image }" :style="tokenBackground(t.image)">{{ t.image ? '' : tokenInitials(t.label) }}</span>
              <span v-if="tokenConditions(t.conditions ?? []).marks.length" class="cond-badges">
                <span v-for="m in tokenConditions(t.conditions ?? []).marks" :key="m.label" class="cond-badge" :class="m.key">
                  <Link v-if="m.key === 'restrained'" /><ShieldOff v-else-if="m.key === 'vulnerable'" /><template v-else>{{ m.label[0] }}</template>
                </span>
              </span>
              <span class="name">{{ t.label }}</span>
            </span>
          </template>
        </div>
      </div>
    </Transition>
    <TableReveal :reveal="data.reveal" />
    <div class="vignette" :style="{ opacity: data.fear / 12 }" />
    <div class="pips fear">
      <span v-for="i in 12" :key="i" class="pip" :class="{ on: i <= data.fear }" />
    </div>
    <div v-if="data.countdowns.length" class="countdowns">
      <div v-for="c in data.countdowns" :key="c.id" class="row">
        <span>{{ c.visibility === 'mystery' ? '?' : (c.label ?? '???') }}</span>
        <span class="pips sm">
          <span v-for="i in c.max" :key="i" class="pip sm" :class="{ on: i <= c.current }" />
        </span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.table { position: fixed; inset: 0; overflow: hidden; background: #0d0d12; color: #e8e4dc; font-family: var(--font-body, sans-serif); }
.layer { position: absolute; inset: 0; background-size: cover; background-position: center; opacity: 0; transition: opacity 1s 1s; }
.layer.show { opacity: 1; z-index: 1; transition: opacity 1s; }
/* Fear glow sits behind the fear pips only, growing with fear via opacity. */
.vignette { z-index: 2; position: absolute; top: 0; left: 15%; right: 15%; height: 9vw; pointer-events: none; transition: opacity 1s;
  background: radial-gradient(ellipse 50% 70% at 50% 35%, rgba(200, 80, 96, .5), transparent 70%); }
.pips { display: flex; }
.fear { z-index: 2; position: absolute; top: 2vw; left: 0; right: 0; justify-content: center; gap: 1.2vw; }
.pip { width: 3vw; height: 3vw; border-radius: 50%; border: 2px solid #c85060; background: rgba(0, 0, 0, .35); transition: all .4s; }
.pip.on { background: #c85060; box-shadow: 0 0 2vw #c85060; }
.pip.sm { width: 1.6vw; height: 1.6vw; border-color: #c9a15a; box-shadow: none; }
.pip.sm.on { background: #c9a15a; }
.pips.sm { gap: .5vw; }
.countdowns { z-index: 2; position: absolute; left: 0; bottom: 0; padding: 6vw 4vw 3vw 3vw;
  background: radial-gradient(ellipse at bottom left, rgba(0, 0, 0, .65), transparent 70%); }
.row { display: flex; align-items: center; gap: 1.5vw; font-size: 2vw; padding: .6vw 0; color: #c9a15a; text-shadow: 0 0 .8vw #000, 0 0 .3vw #000; }
.stage { z-index: 1; position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; background: rgba(13, 13, 18, .85); }
.mapbox { position: relative; aspect-ratio: var(--ratio); width: min(100vw, calc(100vh * var(--ratio))); transition: opacity .3s; }
.mapbox img { display: block; width: 100%; height: 100%; object-fit: contain; }
.map-enter-active, .map-leave-active { transition: opacity 1s; }
.map-enter-from, .map-leave-to { opacity: 0; }
.token { position: absolute; transform: translate(-50%, -50%); width: 4vw; height: 4vw; transition: left .4s ease, top .4s ease; }
.disc { position: absolute; inset: 0; border-radius: 50%; display: flex; align-items: center; justify-content: center;
  font-size: 1.5vw; font-weight: 700; line-height: 1; color: #0d0d12; border: .2vw solid #0d0d12; box-shadow: 0 0 1vw rgba(0, 0, 0, .7); transition: filter .4s; }
.name { position: absolute; top: 100%; left: 50%; transform: translateX(-50%); margin-top: .2vw; white-space: nowrap; font-size: 1.2vw; color: #e8e4dc; text-shadow: 0 0 .5vw #000, 0 0 .2vw #000; }
.token.pc .disc { background: #c9a15a; }
.token.adversary .disc { background: #c85060; color: #fff; }
.token.npc .disc { background: #5a9aaa; color: #0d0d12; }
.disc.pic { background-color: #0d0d12; border-width: .3vw; }
.token.pc .disc.pic { border-color: #c9a15a; }
.token.adversary .disc.pic { border-color: #c85060; }
.token.npc .disc.pic { border-color: #5a9aaa; }
.token.down .disc { filter: grayscale(1) brightness(.6); }
/* conditions: Hidden fades the token, the rest are badges on its top-right */
.token.cond-hidden .disc { opacity: .45; }
.cond-badges { position: absolute; top: -.2vw; right: -.6vw; display: flex; flex-direction: column; gap: .15vw; z-index: 1; }
.cond-badge { width: 1.3vw; height: 1.3vw; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: .75vw; font-weight: 700; color: #fff; background: #9080b8; border: .1vw solid #0d0d12; box-shadow: 0 0 .4vw rgba(0, 0, 0, .7); }
.cond-badge svg { width: .8vw; height: .8vw; }
.cond-badge.vulnerable { background: #c85060; }
.token.down::after { content: '✕'; position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font-size: 3.4vw; font-weight: 700; color: #fff; text-shadow: 0 0 .5vw #000, 0 0 .2vw #000; }
/* Above the map and atmosphere (DOM order, z 1), below pips and countdowns (z 2). */
@media (prefers-reduced-motion: reduce) { .layer, .layer.show, .vignette, .pip, .token, .disc, .mapbox, .map-enter-active, .map-leave-active { transition: none; } }
</style>
