<script setup lang="ts">
import { X } from '@lucide/vue'
import type { Session } from '~/server/utils/db'

const props = defineProps<{ sessionId: number }>()
const emit = defineEmits<{ returned: []; cancel: [] }>()
const api = useApi()
const { data: cachedSession } = useNuxtData<Session>(`session-${props.sessionId}`)
const mode = ref<'preserve' | 'reset'>('preserve')
const saving = ref(false)
const error = ref('')
const panel = ref<HTMLElement | null>(null)
const titleId = useId()
const descriptionId = useId()
let previousFocus: HTMLElement | null = null

function cancel() {
  if (!saving.value) emit('cancel')
}

function focusable() {
  return Array.from(panel.value?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)') ?? [])
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    cancel()
  } else if (event.key === 'Tab') {
    const elements = focusable()
    const first = elements[0] ?? panel.value
    const last = elements.at(-1) ?? panel.value
    if (!elements.length || (event.shiftKey && document.activeElement === first) || (!event.shiftKey && document.activeElement === last)) {
      event.preventDefault()
      ;(event.shiftKey ? last : first)?.focus()
    }
  }
}

function keepFocus(event: FocusEvent) {
  if (panel.value && !panel.value.contains(event.target as Node)) {
    ;(focusable()[0] ?? panel.value).focus()
  }
}

onMounted(async () => {
  previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
  document.addEventListener('keydown', onKeydown)
  document.addEventListener('focusin', keepFocus)
  await nextTick()
  panel.value?.querySelector<HTMLInputElement>('input[value="preserve"]')?.focus()
})

onUnmounted(() => {
  document.removeEventListener('keydown', onKeydown)
  document.removeEventListener('focusin', keepFocus)
  if (previousFocus?.isConnected) previousFocus.focus()
})

async function submit() {
  if (saving.value) return
  saving.value = true
  error.value = ''
  panel.value?.focus()
  try {
    const session = await api.post<Session>(`/api/sessions/${props.sessionId}/mark-prep`, { mode: mode.value })
    cachedSession.value = session
    emit('returned')
  } catch (cause) {
    const failure = cause as { data?: { statusMessage?: string; message?: string }; message?: string }
    error.value = failure?.data?.statusMessage || failure?.data?.message || failure?.message || 'Could not return the session to prep'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Teleport to="body">
    <div class="return-overlay" @click.self="cancel">
      <section ref="panel" class="return-dialog" role="dialog" aria-modal="true" :aria-labelledby="titleId" :aria-describedby="descriptionId" :aria-busy="saving" tabindex="-1">
        <header>
          <h2 :id="titleId">Return to prep</h2>
          <button type="button" class="close" aria-label="Cancel return to prep" :disabled="saving" @click="cancel"><X :size="18" /></button>
        </header>
        <p :id="descriptionId" class="intro">Choose what to keep from this run. Nothing changes until you return to prep.</p>
        <form @submit.prevent="submit">
          <fieldset :disabled="saving">
            <legend>Live session state</legend>
            <label class="mode-choice" :class="{ selected: mode === 'preserve' }">
              <input v-model="mode" type="radio" name="return-mode" value="preserve" />
              <span><strong>Preserve</strong><span class="choice-description">Keep the timeline, current scene, combat, and beat usage so you can resume this run.</span></span>
            </label>
            <label class="mode-choice reset" :class="{ selected: mode === 'reset' }">
              <input v-model="mode" type="radio" name="return-mode" value="reset" />
              <span><strong>Reset</strong><span class="choice-description">Permanently clear the timeline and live run state: combat, active scene, and beat usage. Start a fresh run next time.</span></span>
            </label>
          </fieldset>
          <p class="unchanged">Both options keep campaign Fear, character sheets, prep scenes, library entries, and prepared references unchanged.</p>
          <p v-if="mode === 'reset'" class="reset-warning">Reset cannot be undone. Return to prep to confirm clearing this run.</p>
          <p v-if="error" class="return-error" role="alert">{{ error }}</p>
          <footer>
            <button type="button" :disabled="saving" @click="cancel">Cancel</button>
            <button type="submit" class="submit" :class="{ destructive: mode === 'reset' }" :disabled="saving">{{ saving ? 'Returning…' : 'Return to prep' }}</button>
          </footer>
        </form>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.return-overlay { position: fixed; inset: 0; z-index: 1000; display: flex; align-items: center; justify-content: center; padding: 20px; background: rgba(3, 9, 15, .78); }
.return-dialog { width: 480px; max-width: 100%; max-height: 90dvh; overflow-y: auto; padding: 24px; color: var(--text-primary); background: var(--bg-secondary); border: 1px solid var(--border); border-radius: var(--radius-lg); box-shadow: var(--shadow-overlay); font-family: var(--font-body); }
header { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
h2 { font: 400 24px var(--font-display); margin: 0; }
button { min-height: 36px; padding: 8px 12px; font: inherit; font-size: 12px; color: var(--text-secondary); background: transparent; border: 1px solid var(--border); border-radius: var(--radius-sm); }
.close { display: flex; align-items: center; justify-content: center; border: 0; padding: 6px; }
.intro, .unchanged { font-size: 12px; line-height: 1.6; color: var(--text-secondary); margin: 16px 0; }
fieldset { border: 0; padding: 0; margin: 0; display: grid; gap: 10px; }
legend { font-size: 10px; letter-spacing: 1px; text-transform: uppercase; color: var(--text-muted); margin-bottom: 10px; }
.mode-choice { display: flex; align-items: flex-start; gap: 10px; padding: 14px; border: 1px solid var(--border); border-radius: var(--radius-md); cursor: pointer; }
.mode-choice.selected { border-color: var(--accent-border); background: var(--accent-bg); }
.mode-choice input { margin: 3px 0 0; accent-color: var(--accent); flex-shrink: 0; }
.mode-choice strong { display: block; font-size: 13px; color: var(--accent); margin-bottom: 4px; }
.choice-description { display: block; font-size: 12px; line-height: 1.6; color: var(--text-secondary); }
.reset.selected { border-color: var(--red); background: var(--red-bg); }
.reset strong { color: var(--red); }
.reset input { accent-color: var(--red); }
.reset-warning, .return-error { font-size: 12px; line-height: 1.6; color: var(--red); }
.return-error { padding: 10px; border-left: 2px solid var(--red); background: var(--red-bg); }
footer { display: flex; justify-content: flex-end; gap: 8px; margin-top: 20px; }
.submit { color: var(--accent); background: var(--accent-bg); border-color: var(--accent-border); }
.submit.destructive { color: var(--red); background: var(--red-bg); border-color: var(--red); }
button:disabled, fieldset:disabled { opacity: .5; cursor: default; }
button:focus-visible, input:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
@media (max-width: 600px) { .return-overlay { padding: 10px; } .return-dialog { padding: 18px; } footer button { flex: 1; } }
@media (prefers-reduced-motion: reduce) { *, *::before, *::after { transition: none !important; animation: none !important; } }
</style>
