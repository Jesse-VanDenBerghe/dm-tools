<script setup lang="ts">
definePageMeta({ layout: false })

const id = useRoute().params.id
const { data, refresh } = await useFetch<{
  fear: number
  image: string | null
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
@media (prefers-reduced-motion: reduce) { .layer, .layer.show, .vignette, .pip { transition: none; } }
</style>
