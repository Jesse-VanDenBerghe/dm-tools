<script setup lang="ts">
definePageMeta({ layout: false })

const id = useRoute().params.id
const { data, refresh } = await useFetch<{
  fear: number
  countdowns: { id: number; label: string; current: number; max: number }[]
  party: { id: number; name: string; hp: number; maxHp: number; stress: number; maxStress: number; hope: number }[]
}>(`/api/table/${id}/state`)

let es: EventSource | undefined
let timer: ReturnType<typeof setTimeout> | undefined
onMounted(() => {
  es = new EventSource(`/api/table/${id}/stream`) // auto-reconnects; first message resyncs
  es.onmessage = () => {
    clearTimeout(timer)
    timer = setTimeout(refresh, 100) // coalesce bursts
  }
})
onBeforeUnmount(() => es?.close())
</script>

<template>
  <div v-if="data" class="table">
    <section>
      <h1>Fear</h1>
      <div class="pips">
        <span v-for="i in 12" :key="i" class="pip" :class="{ on: i <= data.fear }" />
      </div>
    </section>
    <section v-if="data.countdowns.length">
      <h2>Countdowns</h2>
      <div v-for="c in data.countdowns" :key="c.id" class="row">
        <span>{{ c.label }}</span>
        <span class="pips"><span v-for="i in c.max" :key="i" class="pip sm" :class="{ on: i <= c.current }" /></span>
      </div>
    </section>
    <section v-if="data.party.length">
      <h2>Party</h2>
      <div v-for="p in data.party" :key="p.id" class="row">
        <span>{{ p.name }}</span>
        <span>HP {{ p.hp }}/{{ p.maxHp }} · Stress {{ p.stress }}/{{ p.maxStress }} · Hope {{ p.hope }}</span>
      </div>
    </section>
  </div>
</template>

<style scoped>
.table { min-height: 100vh; padding: 4vw; background: #0d0d12; color: #e8e4dc; font-family: var(--font-body, sans-serif); }
h1 { font-size: 3vw; letter-spacing: .3em; text-transform: uppercase; margin: 0 0 2vw; }
h2 { font-size: 1.4vw; letter-spacing: .2em; text-transform: uppercase; opacity: .6; margin: 3vw 0 1vw; }
.pips { display: flex; gap: 1.2vw; }
.pip { width: 5vw; height: 5vw; border-radius: 50%; border: 2px solid #c85060; opacity: .3; transition: all .4s; }
.pip.on { background: #c85060; opacity: 1; box-shadow: 0 0 2vw #c85060; }
.pip.sm { width: 1.6vw; height: 1.6vw; border-color: #c9a15a; }
.pip.sm.on { background: #c9a15a; box-shadow: none; }
.pips:has(.sm) { gap: .5vw; }
.row { display: flex; justify-content: space-between; align-items: center; font-size: 2vw; padding: .6vw 0; }
</style>
