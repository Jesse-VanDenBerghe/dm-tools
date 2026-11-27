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
    <div class="ui-dialog-backdrop return-overlay" @click.self="cancel">
      <section ref="panel" class="ui-dialog narrow" role="dialog" aria-modal="true" :aria-labelledby="titleId" :aria-describedby="descriptionId" :aria-busy="saving" tabindex="-1">
        <header class="ui-dialog-head">
          <h2 :id="titleId" class="ui-dialog-title">Return to prep</h2>
          <button type="button" class="ui-dialog-close" aria-label="Cancel return to prep" :disabled="saving" @click="cancel"><X :size="18" /></button>
        </header>
        <p :id="descriptionId" class="ui-help intro">Choose what to keep from this run. Nothing changes until you return to prep.</p>
        <form @submit.prevent="submit">
          <fieldset :disabled="saving">
            <legend class="ui-label">Live session state</legend>
            <label class="ui-row ui-dialog-choice mode-choice" :class="{ active: mode === 'preserve' }">
              <input v-model="mode" type="radio" name="return-mode" value="preserve" />
              <span><strong>Preserve</strong><span class="choice-description">Keep the timeline, current scene, combat, and beat usage so you can resume this run.</span></span>
            </label>
            <label class="ui-row ui-dialog-choice mode-choice reset" :class="{ active: mode === 'reset' }">
              <input v-model="mode" type="radio" name="return-mode" value="reset" />
              <span><strong>Reset</strong><span class="choice-description">Permanently clear the timeline and live run state: combat, active scene, and beat usage. Start a fresh run next time.</span></span>
            </label>
          </fieldset>
          <p class="ui-help unchanged">Both options keep campaign Fear, character sheets, prep scenes, library entries, and prepared references unchanged.</p>
          <p v-if="mode === 'reset'" class="ui-error">Reset cannot be undone. Return to prep to confirm clearing this run.</p>
          <p v-if="error" class="ui-error return-error" role="alert">{{ error }}</p>
          <footer class="ui-dialog-foot">
            <button type="button" class="ui-text-btn" :disabled="saving" @click="cancel">Cancel</button>
            <button type="submit" class="ui-btn-outline submit" :class="{ destructive: mode === 'reset' }" :disabled="saving">{{ saving ? 'Returning…' : 'Return to prep' }}</button>
          </footer>
        </form>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.intro { margin-bottom: 16px; }
fieldset { border: 0; padding: 0; margin: 0; display: flex; flex-direction: column; }
fieldset:disabled { opacity: .5; }
legend { margin-bottom: 6px; padding: 0; }
.mode-choice { align-items: flex-start; gap: 12px; padding: 12px 8px; }
.mode-choice input { margin: 3px 0 0; accent-color: var(--accent); flex-shrink: 0; }
.mode-choice strong { display: block; margin-bottom: 3px; font-size: 13px; font-weight: 500; color: var(--accent); }
.choice-description { display: block; font-size: 12px; line-height: 1.6; color: var(--text-secondary); }
.reset strong { color: var(--red); }
.reset input { accent-color: var(--red); }
.reset.active { background: linear-gradient(90deg, var(--red-bg), transparent 85%); box-shadow: inset 2px 0 0 var(--red); }
.unchanged { margin: 16px 0 8px; }
.return-error { margin-top: 8px; }
.submit.destructive { color: var(--red); border-color: var(--red); }
.submit.destructive:hover:not(:disabled) { color: var(--red); border-color: var(--red); background: var(--red-bg); }
@media (max-width: 600px) { .ui-dialog-foot button { flex: 1; justify-content: center; } }
@media (prefers-reduced-motion: reduce) { *, *::before, *::after { transition: none !important; animation: none !important; } }
</style>
