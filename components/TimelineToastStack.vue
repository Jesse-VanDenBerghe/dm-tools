<script setup lang="ts">
import { Check, X } from '@lucide/vue'
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'

const { notices, dismiss } = useTimelineToasts()
const stack = ref<HTMLElement | null>(null)
const visible = computed(() => notices.value.slice(0, 3))
const hovering = ref(false)
const focused = ref(false)
const paused = computed(() => hovering.value || focused.value)
const timers = new Map<string, { remaining: number; started: number; handle?: ReturnType<typeof setTimeout> }>()
let mounted = false

function updateTimers() {
  if (!mounted) return
  const ids = new Set(visible.value.map(notice => notice.id))
  for (const [id, timer] of timers) {
    if (!ids.has(id)) {
      clearTimeout(timer.handle)
      timers.delete(id)
    }
  }
  for (const id of ids) {
    let timer = timers.get(id)
    if (!timer) {
      timer = { remaining: 6000, started: 0 }
      timers.set(id, timer)
    }
    if (paused.value && timer.handle !== undefined) {
      clearTimeout(timer.handle)
      timer.remaining = Math.max(0, timer.remaining - (Date.now() - timer.started))
      timer.handle = undefined
    } else if (!paused.value && timer.handle === undefined) {
      timer.started = Date.now()
      timer.handle = setTimeout(() => dismiss(id), timer.remaining)
    }
  }
}

function onFocusOut(event: FocusEvent) {
  focused.value = event.relatedTarget instanceof Node
    && event.currentTarget instanceof HTMLElement && event.currentTarget.contains(event.relatedTarget)
}

function dismissNotice(id: string) {
  dismiss(id)
  nextTick(() => { focused.value = stack.value?.contains(document.activeElement) ?? false })
}

watch([visible, paused], updateTimers)
onMounted(() => {
  mounted = true
  updateTimers()
})
onUnmounted(() => {
  mounted = false
  for (const timer of timers.values()) clearTimeout(timer.handle)
  timers.clear()
})
</script>

<template>
  <Teleport to="body">
    <div
      ref="stack" class="timeline-toasts" aria-live="polite" aria-relevant="additions" aria-label="Timeline updates"
      @mouseenter="hovering = true" @mouseleave="hovering = false"
      @focusin="focused = true" @focusout="onFocusOut"
    >
      <TransitionGroup name="timeline-toast">
        <article v-for="notice in visible" :key="notice.id" class="timeline-toast">
          <Check :size="17" class="saved-icon" aria-hidden="true" />
          <div><strong>Added to timeline</strong><p>{{ notice.content }}</p></div>
          <button type="button" :aria-label="`Dismiss timeline update: ${notice.content}`" @click="dismissNotice(notice.id)"><X :size="16" /></button>
        </article>
      </TransitionGroup>
    </div>
  </Teleport>
</template>

<style scoped>
.timeline-toasts { position: fixed; right: 24px; bottom: 24px; z-index: 300; display: grid; gap: 10px; width: min(420px, calc(100vw - 32px)); pointer-events: none; }
.timeline-toast { display: flex; align-items: start; gap: 10px; padding: 14px; border: 1px solid var(--accent-border); border-left: 3px solid var(--green); border-radius: var(--radius-md); background: var(--bg-secondary); box-shadow: var(--shadow-overlay); pointer-events: auto; }
.saved-icon { color: var(--green); flex-shrink: 0; margin-top: 2px; }
.timeline-toast > div { flex: 1; min-width: 0; }
.timeline-toast strong { color: var(--accent); font: 600 12px var(--font-body); }
.timeline-toast p { margin-top: 5px; color: var(--text-primary); font: 13px/1.5 var(--font-body); overflow-wrap: anywhere; white-space: pre-wrap; max-height: 150px; overflow-y: auto; }
.timeline-toast button { border: none; background: none; color: var(--text-secondary); padding: 2px; flex-shrink: 0; }
.timeline-toast button:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
.timeline-toast-enter-active, .timeline-toast-leave-active { transition: opacity .15s ease, transform .15s ease; }
.timeline-toast-enter-from, .timeline-toast-leave-to { opacity: 0; transform: translateY(6px); }
@media (max-width: 600px) { .timeline-toasts { right: 16px; bottom: 16px; } }
@media (prefers-reduced-motion: reduce) { .timeline-toast-enter-active, .timeline-toast-leave-active { transition: none; } }
</style>
