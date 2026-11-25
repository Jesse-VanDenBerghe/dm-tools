<script setup lang="ts">
const props = defineProps<{ reveal: { url: string; label: string } | null }>()

// A failed image hides the overlay (reset when the url changes). A cached/hydrated image may never fire @error, so the ref callback checks it.
const failed = ref(false)
// The art is sized from its own aspect ratio (largest box within 80vw x 72vh), so small images scale up and the caption sits right under it.
const ratio = ref(0)
watch(() => props.reveal?.url, () => { failed.value = false; ratio.value = 0 })
const read = (i: HTMLImageElement | null) => {
  if (!i?.complete) return
  if (i.naturalWidth) ratio.value = i.naturalWidth / i.naturalHeight
  else failed.value = true
}
const check = (el: unknown) => read(el as HTMLImageElement | null)
</script>

<template>
  <Transition name="reveal">
    <!-- The backdrop is not keyed: swapping art only re-keys the figure, so the map stays dimmed.
         The swap is a plain re-key plus a CSS fade-in, not an out-in <Transition>: that waits on
         requestAnimationFrame/transitionend and never completes in a background tab. -->
    <div v-if="reveal && !failed" class="reveal">
      <figure :key="reveal.url" class="reveal-art">
        <img :ref="check" :src="reveal.url" alt="" :style="{ '--ratio': ratio || 1, opacity: ratio ? 1 : 0 }" @load="read($event.target as HTMLImageElement)" @error="failed = true">
        <figcaption v-if="reveal.label && ratio" class="reveal-label">{{ reveal.label }}</figcaption>
      </figure>
    </div>
  </Transition>
</template>

<style scoped>
.reveal { z-index: 1; position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1.5vw; background: rgba(0, 0, 0, .7); }
.reveal img { display: block; aspect-ratio: var(--ratio); width: min(80vw, calc(72vh * var(--ratio))); object-fit: contain; box-shadow: 0 0 3vw rgba(0, 0, 0, .8); }
.reveal-art { margin: 0; display: flex; flex-direction: column; align-items: center; gap: 1.5vw; animation: reveal-art-in .3s; }
.reveal-label { font-size: 2.4vw; color: #e8e4dc; text-shadow: 0 0 .8vw #000, 0 0 .3vw #000; }
.reveal-enter-active, .reveal-leave-active { transition: opacity .6s; }
.reveal-enter-from, .reveal-leave-to { opacity: 0; }
@keyframes reveal-art-in { from { opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .reveal-enter-active, .reveal-leave-active { transition: none; } .reveal-art { animation: none; } }
</style>
