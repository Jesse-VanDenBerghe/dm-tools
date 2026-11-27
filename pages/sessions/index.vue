<script setup lang="ts">
import { Play, Pencil, ScrollText, BookOpen, Plus, ArrowRight, ArrowLeft, Trash2 } from '@lucide/vue'
import type { Session } from '~/server/utils/db'

type TimelineSession = Session & {
  cover: string | null
  recapExcerpt: string | null
  scenes: { slug: string; name: string; active: boolean }[]
  threads: string[]
  recentEvents: string[]
  eventCount: number
}

const api = useApi()
const router = useRouter()
const returningSession = ref<Session | null>(null)

const { data: sessions, refresh } = await useAsyncData('sessions', () =>
  api.get<TimelineSession[]>('/api/sessions')
)

// Track order: played (oldest first) → running → queued (ready, then prep, in DM order).
const past = computed(() => (sessions.value ?? []).filter(s => s.phase === 'recap' || s.phase === 'finished').reverse())
const running = computed(() => sessions.value?.find(s => s.phase === 'run') ?? null)
const queued = computed(() => [
  ...(sessions.value ?? []).filter(s => s.phase === 'ready'),
  ...(sessions.value ?? []).filter(s => s.phase === 'prep'),
])
const track = computed(() => [...past.value, ...(running.value ? [running.value] : []), ...queued.value])

// Long campaigns: only the last RECENT played sessions keep a cover; older ones shrink to dots.
const RECENT = 4
const older = computed(() => past.value.length - RECENT >= 2 ? past.value.slice(0, past.value.length - RECENT) : [])
const items = computed(() => {
  const full = new Set(track.value.filter(s => !older.value.includes(s)).map(s => s.id))
  if (selected.value) full.add(selected.value.id) // a selected old session grows back into a cover
  return track.value.map(s => ({ s, dot: !full.has(s.id) }))
})
const olderLabel = computed(() => {
  const [a, b] = [older.value[0]?.sessionNumber, older.value.at(-1)?.sessionNumber]
  return a && b ? `Sessions ${a}–${b}` : `${older.value.length} earlier sessions`
})

const selectedId = ref<number | null>(null)
const selected = computed(() => {
  const list = sessions.value ?? []
  return list.find(s => s.id === selectedId.value)
    ?? running.value
    ?? list.find(s => s.phase === 'recap')
    ?? past.value.at(-1)
    ?? queued.value[0]
    ?? null
})

const PHASE_LABEL: Record<Session['phase'], string> = { prep: 'Prep', ready: 'Ready', run: 'Live', recap: 'Recap', finished: 'Played' }
const ACTION: Record<Session['phase'], { label: string; icon: unknown }> = {
  run: { label: 'Resume run', icon: Play },
  ready: { label: 'Continue prep', icon: Pencil },
  prep: { label: 'Continue prep', icon: Pencil },
  recap: { label: 'Finish recap', icon: ScrollText },
  finished: { label: 'Open recap', icon: BookOpen },
}

function open(s: Session) {
  router.push(`/sessions/${s.id}/${s.phase === 'ready' ? 'prep' : s.phase}`)
}

function displayName(s: Session): string {
  return s.title || (s.sessionNumber ? `Session ${s.sessionNumber}` : 'Next session')
}

function formatDate(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso.includes('T') ? iso : iso + 'Z')
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

function formatSince(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso.includes('T') ? iso : iso + 'Z')
  const time = d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false })
  return d.toDateString() === new Date().toDateString() ? time : `${formatDate(iso)}, ${time}`
}

function subtitle(s: TimelineSession): string {
  // Untitled sessions already show "Session N" as their name.
  const num = !s.title ? '' : s.sessionNumber ? `Session ${s.sessionNumber} · ` : ''
  if (s.phase === 'run') return `${num}running since ${formatSince(s.runStartedAt)}`
  if (s.phase === 'recap') return `${num}played ${formatDate(s.runStartedAt)} · ${s.eventCount} timeline events to recap`
  if (s.phase === 'finished') return `${num}played ${formatDate(s.runStartedAt)}`
  return `${num}${s.phase === 'ready' ? 'ready to run' : 'in preparation'}`
}

const creating = ref(false)
async function createSession() {
  if (creating.value) return // fast repeat clicks would create several sessions
  creating.value = true
  try {
    const s = await api.post<Session>('/api/sessions', {})
    await refresh()
    selectedId.value = s.id
  } finally {
    creating.value = false
  }
}

const confirmingDelete = ref(false)
const DELETE_WARNING: Record<Session['phase'], string> = {
  prep: 'Delete this session and its prep?',
  ready: 'Delete this session and its prep?',
  run: 'Delete the running session, its timeline and combat? This cannot be undone.',
  recap: 'Delete this session, its timeline and recap draft? This cannot be undone.',
  finished: 'Delete this session, its timeline and recap? The vault note stays. This cannot be undone.',
}
async function deleteSession(s: Session) {
  await api.del(`/api/sessions/${s.id}`)
  confirmingDelete.value = false
  selectedId.value = null
  refresh()
}

async function setPhase(s: Session, to: 'ready' | 'prep') {
  await api.post(`/api/sessions/${s.id}/mark-${to}`, {})
  refresh()
}

// --- Rename ---
const editing = ref(false)
const editingTitle = ref('')
const titleInput = ref<HTMLInputElement>()

async function startEdit(s: Session) {
  editingTitle.value = s.title ?? ''
  editing.value = true
  await nextTick()
  titleInput.value?.focus()
}

async function commitEdit(s: Session) {
  if (!editing.value) return
  editing.value = false
  await api.put(`/api/sessions/${s.id}`, { title: editingTitle.value.trim() || null })
  refresh()
}

watch(() => selected.value?.id, () => { editing.value = false; confirmingDelete.value = false })

// ← / → step through the timeline.
function onKey(e: KeyboardEvent) {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
  const t = e.target as HTMLElement
  if (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) return
  const i = track.value.findIndex(s => s.id === selected.value?.id)
  const next = track.value[i + (e.key === 'ArrowLeft' ? -1 : 1)]
  if (next) { selectedId.value = next.id; e.preventDefault() }
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))

// --- Reorder queued sessions (ready stays before prep, as the server expects) ---
async function move(s: Session, delta: -1 | 1) {
  const zone = queued.value.filter(q => q.phase === s.phase)
  const i = zone.findIndex(q => q.id === s.id)
  const j = i + delta
  if (j < 0 || j >= zone.length) return
  const reordered = [...zone]
  ;[reordered[i], reordered[j]] = [reordered[j], reordered[i]]
  const other = queued.value.filter(q => q.phase !== s.phase)
  const combined = s.phase === 'ready' ? [...reordered, ...other] : [...other, ...reordered]
  await $fetch('/api/sessions/reorder', { method: 'PATCH', body: { orderedIds: combined.map(q => q.id) } })
  refresh()
}

const stats = computed(() => [`${past.value.length} played`, running.value ? 'one live' : '', queued.value.length ? `${queued.value.length} planned` : ''].filter(Boolean).join(' · '))
const backdrop = computed(() => selected.value?.cover ? [selected.value.cover] : past.value.map(s => s.cover).filter(Boolean).slice(-4) as string[])

const canMove = (s: Session, delta: -1 | 1) => {
  const zone = queued.value.filter(q => q.phase === s.phase)
  const j = zone.findIndex(q => q.id === s.id) + delta
  return j >= 0 && j < zone.length
}
</script>

<template>
  <div class="ui-page sessions-page">
    <PageHero eyebrow="Campaign" title="Sessions" :stats="stats" :backdrop="backdrop">
      <template #action>
        <button type="button" class="ui-btn-outline" :disabled="creating" @click="createSession"><Plus :size="14" /> Next session</button>
      </template>
    </PageHero>

    <div class="ui-two-col">
      <nav class="session-list" aria-label="Session timeline">
        <h2 class="ui-section-heading">Timeline <span class="ui-section-meta">← → to step through</span></h2>
        <div v-if="older.length" class="ui-label older-label">{{ olderLabel }}</div>
        <button
          v-for="{ s, dot } in items"
          :key="s.id"
          type="button"
          class="ui-art-row compact node session-row"
          :class="[`node--${s.phase}`, { 'node--selected': selected?.id === s.id, active: selected?.id === s.id, 'no-art': dot, 'older-row': dot }]"
          :aria-current="selected?.id === s.id ? 'true' : undefined"
          @click="selectedId = s.id"
        >
          <div v-if="!dot" class="ui-art-strip" :class="{ 'no-art': !s.cover }" :style="s.cover ? { backgroundImage: `url(&quot;${s.cover}&quot;)` } : undefined">
            <span v-if="!s.cover" class="ui-art-initials">{{ s.sessionNumber ?? '?' }}</span>
          </div>
          <div class="ui-art-text">
            <div class="ui-art-top">
              <span class="ui-art-name">{{ displayName(s) }}</span>
              <span v-if="s.phase !== 'finished'" class="ui-chip" :class="`phase--${s.phase}`">{{ PHASE_LABEL[s.phase] }}</span>
              <span v-if="dot" class="ui-art-aside">{{ formatDate(s.runStartedAt) }}</span>
            </div>
            <div v-if="!dot" class="ui-art-meta">{{ subtitle(s) }}</div>
          </div>
        </button>
        <p v-if="!track.length" class="ui-muted empty">No sessions yet. Start prep with Next session above.</p>
      </nav>

      <aside v-if="selected" class="ui-rail detail">
        <div class="detail-head">
          <div class="ui-label ui-label-accent">{{ subtitle(selected) }}</div>
          <input
            v-if="editing"
            ref="titleInput"
            v-model="editingTitle"
            class="detail-title-input"
            placeholder="Session title"
            @keydown.enter.prevent="commitEdit(selected)"
            @keydown.escape="editing = false"
            @blur="commitEdit(selected)"
          />
          <h2 v-else class="detail-title" :class="{ dim: !selected.title }">
            {{ displayName(selected) }}
            <button class="icon-btn" title="Rename" aria-label="Rename session" @click="startEdit(selected)"><Pencil :size="13" /></button>
          </h2>
          <div>
            <button class="ui-btn-outline" @click="open(selected)">
              <component :is="ACTION[selected.phase].icon" :size="14" />
              {{ ACTION[selected.phase].label }}
            </button>
          </div>
        </div>

        <div class="hero-actions">
          <button v-if="selected.phase === 'prep'" class="ui-text-btn" @click="setPhase(selected, 'ready')">Mark ready</button>
          <button v-if="selected.phase === 'ready'" class="ui-text-btn" @click="setPhase(selected, 'prep')">Back to prep</button>
          <button v-if="selected.phase === 'run'" class="ui-text-btn" @click="returningSession = selected">Back to prep</button>
          <template v-if="selected.phase === 'prep' || selected.phase === 'ready'">
            <button class="ui-text-btn" :disabled="!canMove(selected, -1)" aria-label="Move earlier" @click="move(selected, -1)"><ArrowLeft :size="12" /> Earlier</button>
            <button class="ui-text-btn" :disabled="!canMove(selected, 1)" aria-label="Move later" @click="move(selected, 1)">Later <ArrowRight :size="12" /></button>
          </template>
          <span class="spacer" />
          <template v-if="confirmingDelete">
            <span class="ui-help confirm-text">{{ DELETE_WARNING[selected.phase] }}</span>
            <button class="ui-text-btn danger confirm-delete" @click="deleteSession(selected)">Delete</button>
            <button class="ui-text-btn" @click="confirmingDelete = false">Cancel</button>
          </template>
          <button v-else class="ui-text-btn danger" @click="confirmingDelete = true"><Trash2 :size="12" /> Delete</button>
        </div>

        <section class="detail-block">
          <div class="ui-label ui-label-accent">{{ selected.phase === 'run' ? 'Latest at the table' : 'Recap' }}</div>
          <ul v-if="selected.phase === 'run' && selected.recentEvents.length" class="ui-list detail-list">
            <li v-for="(e, i) in selected.recentEvents" :key="i" class="ui-divider">{{ e }}</li>
          </ul>
          <p v-else-if="selected.recapExcerpt" class="ui-prose recap">{{ selected.recapExcerpt }}<span v-if="selected.recapExcerpt.length >= 280">…</span></p>
          <p v-else class="ui-muted">
            {{ selected.phase === 'run' ? 'Nothing captured yet.' : selected.phase === 'recap' ? 'No recap written yet.' : selected.phase === 'finished' ? 'No recap saved.' : 'Recap appears after the session is played.' }}
          </p>
        </section>

        <section class="detail-block">
          <div class="ui-label">Scenes</div>
          <ul v-if="selected.scenes.length" class="ui-list detail-list">
            <li v-for="sc in selected.scenes" :key="sc.slug" class="ui-divider" :class="{ active: sc.active }">
              {{ sc.name }}<span v-if="sc.active" class="active-tag"> · active</span>
            </li>
          </ul>
          <p v-else class="ui-muted">No scenes planned.</p>
        </section>

        <section class="detail-block">
          <div class="ui-label">Threads</div>
          <ul v-if="selected.threads.length" class="ui-list detail-list">
            <li v-for="t in selected.threads" :key="t" class="ui-divider">{{ t }}</li>
          </ul>
          <p v-else class="ui-muted">No threads linked to these scenes.</p>
        </section>

        <TableImageDrop :key="selected.id" owner-type="session" :owner-ref="String(selected.id)" label="Cover image" @change="refresh()" />
      </aside>
    </div>

    <ReturnToPrepDialog v-if="returningSession" :session-id="returningSession.id" @cancel="returningSession = null" @returned="returningSession = null; refresh()" />
  </div>
</template>

<style scoped>
/* layout and timeline-only pieces; shared looks live in assets/css/ui.css, the header in PageHero */
.session-list { display: flex; flex-direction: column; }
.session-list .ui-section-heading { margin-top: 0; }
.older-label { padding: 0 8px 4px; }

/* the rows are buttons (they select, not navigate): undo the global button box */
.node--finished .ui-art-strip { filter: saturate(0.7); }
.older-row .ui-art-text { padding: 8px 0; }
.older-row .ui-art-name { font-size: 15px; color: var(--text-secondary); }

.phase--run { color: var(--green); border-color: currentColor; }
.phase--recap { color: var(--orange); border-color: currentColor; }
.phase--prep, .phase--ready { color: var(--blue); border-color: currentColor; }

.detail { margin-top: 0; }
.detail-head { display: flex; flex-direction: column; gap: 8px; }
.detail-title { display: flex; align-items: center; gap: 8px; margin: 0; font-family: var(--font-display); font-size: 26px; font-weight: 400; line-height: 1.2; color: var(--text-primary); }
.detail-title.dim { color: var(--text-secondary); }
.detail-title-input {
  padding: 0 0 2px; background: none; border: none; border-bottom: 1px solid var(--accent-line-strong); border-radius: 0;
  font-family: var(--font-display); font-size: 26px; line-height: 1.2; color: var(--text-primary);
}
.detail-title-input:focus { box-shadow: none; border-color: transparent; border-bottom-color: var(--accent); }
.icon-btn { display: inline-flex; padding: 0; background: none; border: none; color: var(--text-muted); cursor: pointer; }
.icon-btn:hover { color: var(--accent); }

.hero-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; }
.spacer { flex: 1; }
.confirm-text { flex-basis: 100%; }
.confirm-delete { color: var(--red); }

.detail-block { display: flex; flex-direction: column; gap: 8px; }
.recap { margin: 0; white-space: pre-line; }
.detail-list li { padding: 7px 0; font-size: 14px; color: var(--text-primary); }
.detail-list .active { color: var(--green); }
.active-tag { font-size: 12px; }
.empty { padding: 14px 8px; }
</style>
