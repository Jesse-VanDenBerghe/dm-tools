<script setup lang="ts">
import { BellRing, Check, X } from '@lucide/vue'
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
    if (visible.value.find(notice => notice.id === id)?.kind === 'reminder') continue // reminders stay until dismissed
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
        <article v-for="notice in visible" :key="notice.id" class="timeline-toast" :class="notice.kind" :role="notice.kind === 'reminder' ? 'alert' : undefined">
          <BellRing v-if="notice.kind === 'reminder'" :size="17" class="saved-icon" aria-hidden="true" />
          <Check v-else :size="17" class="saved-icon" aria-hidden="true" />
          <div><strong class="ui-label ui-label-accent">{{ notice.kind === 'reminder' ? `Remember · ${notice.title}` : 'Added to timeline' }}</strong><p>{{ notice.content }}</p></div>
          <button type="button" :aria-label="`Dismiss ${notice.kind === 'reminder' ? 'reminder' : 'timeline update'}: ${notice.content}`" @click="dismissNotice(notice.id)"><X :size="16" /></button>
        </article>
      </TransitionGroup>
    </div>
  </Teleport>
</template>

<style scoped>
.timeline-toasts { position: fixed; right: 24px; bottom: 24px; z-index: 300; display: grid; gap: 10px; width: min(420px, calc(100vw - 32px)); pointer-events: none; }
.timeline-toast { display: flex; align-items: start; gap: 10px; padding: 14px 16px; border: none; border-left: 2px solid var(--green); background: var(--bg-secondary); box-shadow: var(--shadow-overlay); pointer-events: auto; }
.saved-icon { color: var(--green); flex-shrink: 0; margin-top: 2px; }
.timeline-toast.reminder { border-left-color: var(--accent); background: linear-gradient(90deg, var(--accent-bg), transparent 70%), var(--bg-secondary); }
.reminder .saved-icon { color: var(--accent); }
.timeline-toast > div { flex: 1; min-width: 0; }
.timeline-toast strong { display: block; font-weight: 400; }
.timeline-toast p { margin: 4px 0 0; color: var(--text-primary); font: 15px/1.5 var(--font-display); overflow-wrap: anywhere; white-space: pre-wrap; max-height: 150px; overflow-y: auto; }
.timeline-toast button { display: inline-flex; border: none; background: none; color: var(--text-muted); padding: 2px; flex-shrink: 0; cursor: pointer; }
.timeline-toast button:hover { color: var(--text-primary); }
.timeline-toast button:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
.timeline-toast-enter-active, .timeline-toast-leave-active { transition: opacity .15s ease, transform .15s ease; }
.timeline-toast-enter-from, .timeline-toast-leave-to { opacity: 0; transform: translateY(6px); }
@media (max-width: 600px) { .timeline-toasts { right: 16px; bottom: 16px; } }
@media (prefers-reduced-motion: reduce) { .timeline-toast-enter-active, .timeline-toast-leave-active { transition: none; } }
</style>
