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

const canMove = (s: Session, delta: -1 | 1) => {
  const zone = queued.value.filter(q => q.phase === s.phase)
  const j = zone.findIndex(q => q.id === s.id) + delta
  return j >= 0 && j < zone.length
}
</script>

<template>
  <div class="sessions-page">
    <Teleport to="#page-title">
      <h1 class="topbar-h1">Sessions</h1>
    </Teleport>

    <nav class="track" aria-label="Session timeline">
      <span v-if="older.length" class="older-label">{{ olderLabel }}</span>
      <template v-for="({ s, dot }, i) in items" :key="s.id">
        <button
          v-if="dot"
          class="dot"
          :title="`${displayName(s)} · ${formatDate(s.runStartedAt)}`"
          :aria-label="`${displayName(s)}, played ${formatDate(s.runStartedAt)}`"
          @click="selectedId = s.id"
        />
        <template v-else>
        <span v-if="i > 0" class="link" :class="{ future: s.phase === 'prep' || s.phase === 'ready' }" />
        <button
          class="node"
          :class="[`node--${s.phase}`, { 'node--selected': selected?.id === s.id }]"
          :aria-current="selected?.id === s.id ? 'true' : undefined"
          @click="selectedId = s.id"
        >
          <span class="cover" :style="s.cover ? { backgroundImage: `url(${s.cover})` } : undefined">
            <span v-if="!s.cover" class="cover-num">{{ s.sessionNumber ?? '?' }}</span>
            <span v-if="s.phase !== 'finished'" class="tag" :class="`tag--${s.phase}`">{{ PHASE_LABEL[s.phase] }}</span>
          </span>
          <span class="node-name">{{ displayName(s) }}</span>
          <span class="node-date">{{ s.runStartedAt ? formatDate(s.runStartedAt) : PHASE_LABEL[s.phase] }}</span>
        </button>
        </template>
      </template>
      <span v-if="track.length" class="link future" />
      <button class="node node--new" :disabled="creating" @click="createSession">
        <span class="cover"><Plus :size="20" /></span>
        <span class="node-name">Next session</span>
        <span class="node-date">Start prep</span>
      </button>
    </nav>

    <section v-if="selected" class="detail">
      <div class="hero" :class="{ 'hero--plain': !selected.cover }" :style="selected.cover ? { backgroundImage: `url(${selected.cover})` } : undefined">
        <div class="hero-text">
          <div class="hero-sub">{{ subtitle(selected) }}</div>
          <input
            v-if="editing"
            ref="titleInput"
            v-model="editingTitle"
            class="hero-title-input"
            placeholder="Session title"
            @keydown.enter.prevent="commitEdit(selected)"
            @keydown.escape="editing = false"
            @blur="commitEdit(selected)"
          />
          <h2 v-else class="hero-title" :class="{ dim: !selected.title }">
            {{ displayName(selected) }}
            <button class="icon-btn" title="Rename" aria-label="Rename session" @click="startEdit(selected)"><Pencil :size="13" /></button>
          </h2>
        </div>
        <button class="primary" @click="open(selected)">
          <component :is="ACTION[selected.phase].icon" :size="14" />
          {{ ACTION[selected.phase].label }}
        </button>
      </div>

      <div class="hero-actions">
        <button v-if="selected.phase === 'prep'" class="link-btn" @click="setPhase(selected, 'ready')">Mark ready</button>
        <button v-if="selected.phase === 'ready'" class="link-btn" @click="setPhase(selected, 'prep')">Back to prep</button>
        <button v-if="selected.phase === 'run'" class="link-btn" @click="returningSession = selected">Back to prep</button>
        <template v-if="selected.phase === 'prep' || selected.phase === 'ready'">
          <button class="link-btn" :disabled="!canMove(selected, -1)" aria-label="Move earlier" @click="move(selected, -1)"><ArrowLeft :size="12" /> Earlier</button>
          <button class="link-btn" :disabled="!canMove(selected, 1)" aria-label="Move later" @click="move(selected, 1)">Later <ArrowRight :size="12" /></button>
        </template>
        <span class="spacer" />
        <template v-if="confirmingDelete">
          <span class="confirm-text">{{ DELETE_WARNING[selected.phase] }}</span>
          <button class="link-btn danger" @click="deleteSession(selected)">Delete</button>
          <button class="link-btn" @click="confirmingDelete = false">Cancel</button>
        </template>
        <button v-else class="link-btn" @click="confirmingDelete = true"><Trash2 :size="12" /> Delete</button>
      </div>

      <div class="columns">
        <div>
          <h3 class="col-label">{{ selected.phase === 'run' ? 'Latest at the table' : 'Recap' }}</h3>
          <ul v-if="selected.phase === 'run' && selected.recentEvents.length" class="events">
            <li v-for="(e, i) in selected.recentEvents" :key="i">{{ e }}</li>
          </ul>
          <p v-else-if="selected.recapExcerpt" class="recap">{{ selected.recapExcerpt }}<span v-if="selected.recapExcerpt.length >= 280">…</span></p>
          <p v-else class="muted">
            {{ selected.phase === 'run' ? 'Nothing captured yet.' : selected.phase === 'recap' ? 'No recap written yet.' : selected.phase === 'finished' ? 'No recap saved.' : 'Recap appears after the session is played.' }}
          </p>
        </div>
        <div>
          <TableImageDrop :key="selected.id" owner-type="session" :owner-ref="String(selected.id)" label="Cover image" @change="refresh()" />
          <h3 class="col-label">Scenes</h3>
          <ul v-if="selected.scenes.length" class="plain">
            <li v-for="sc in selected.scenes" :key="sc.slug" :class="{ active: sc.active }">
              {{ sc.name }}<span v-if="sc.active" class="active-tag"> · active</span>
            </li>
          </ul>
          <p v-else class="muted">No scenes planned.</p>
          <h3 class="col-label">Threads</h3>
          <ul v-if="selected.threads.length" class="plain">
            <li v-for="t in selected.threads" :key="t">{{ t }}</li>
          </ul>
          <p v-else class="muted">No threads linked to these scenes.</p>
        </div>
      </div>
    </section>

    <p v-else class="muted empty">Start your first session with the tile above.</p>
    <ReturnToPrepDialog v-if="returningSession" :session-id="returningSession.id" @cancel="returningSession = null" @returned="returningSession = null; refresh()" />
  </div>
</template>

<style scoped>
.sessions-page { padding: 28px 32px; }

.topbar-h1 {
  font-family: var(--font-display);
  font-size: 20px;
  font-weight: 400;
  color: var(--accent);
  margin: 0;
}

/* Timeline track */
.track {
  display: flex;
  align-items: flex-start;
  overflow-x: auto;
  padding: 4px 2px 18px;
  margin-bottom: 8px;
  scroll-snap-type: x proximity;
}
.link {
  flex: 1 0 24px;
  height: 1px;
  margin-top: 40px;
  background: var(--border-hover);
}
.older-label {
  flex: 0 0 auto;
  align-self: flex-start;
  margin: 33px 10px 0 0;
  font-size: 11px;
  color: var(--text-muted);
  white-space: nowrap;
}
.dot {
  flex: 0 0 auto;
  width: 10px;
  height: 10px;
  margin: 36px 3px 0;
  padding: 0;
  border-radius: 50%;
  border: 1px solid var(--border-hover);
  background: var(--bg-tertiary);
  cursor: pointer;
  transition: background var(--transition-fast), border-color var(--transition-fast), transform var(--transition-fast);
}
.dot:hover, .dot:focus-visible { background: var(--accent); border-color: var(--accent); transform: scale(1.3); }
.dot + .dot { margin-left: 0; }
.link.future { background: none; border-top: 1px dashed var(--border-hover); }

.node {
  flex: 0 0 132px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  background: none;
  border: none;
  padding: 0;
  cursor: pointer;
  scroll-snap-align: center;
  color: var(--text-secondary);
}
.cover {
  position: relative;
  width: 132px;
  height: 80px;
  border-radius: var(--radius-lg);
  border: 1px solid var(--border);
  background: var(--bg-secondary) center / cover no-repeat;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: border-color var(--transition-fast), transform var(--transition-fast);
}
.node:hover .cover { border-color: var(--border-hover); }
.node--selected .cover { border: 2px solid var(--accent); transform: translateY(-2px); }
.node--finished .cover { filter: saturate(0.7); }
.node--prep .cover, .node--ready .cover { border-style: dashed; }
.node--new .cover { border: 1px dashed var(--border-hover); color: var(--text-muted); }
.node--new:hover .cover { border-color: var(--accent); color: var(--accent); }
.cover-num { font-family: var(--font-display); font-size: 28px; color: var(--text-muted); }

.tag {
  position: absolute;
  top: 6px;
  right: 6px;
  font-size: 10px;
  font-weight: 600;
  letter-spacing: .4px;
  padding: 1px 6px;
  border-radius: var(--radius-sm);
  background: rgba(11, 17, 24, 0.75);
}
.tag--run { color: var(--green); }
.tag--recap { color: var(--orange); }
.tag--prep, .tag--ready { color: var(--blue); }

.node-name { font-size: 13px; color: var(--text-primary); max-width: 132px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.node--selected .node-name { color: var(--accent); }
.node-date { font-size: 11px; color: var(--text-muted); }

/* Detail */
.hero {
  position: relative;
  min-height: 34vh;
  border-radius: var(--radius-lg);
  background: var(--bg-secondary) center / cover no-repeat;
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  padding: 20px 24px;
  overflow: hidden;
}
.hero::before {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(to top, rgba(11, 17, 24, 0.92), rgba(11, 17, 24, 0.15) 60%);
}
.hero--plain { min-height: 0; padding: 12px 0 16px; background: none; border-radius: 0; border-bottom: 1px solid var(--border); }
.hero--plain::before { display: none; }
.hero > * { position: relative; }
.hero-sub { font-size: 13px; color: var(--text-secondary); margin-bottom: 4px; }
.hero-title {
  font-family: var(--font-display);
  font-size: 28px;
  font-weight: 400;
  color: var(--text-primary);
  margin: 0;
  display: flex;
  align-items: center;
  gap: 10px;
}
.hero-title.dim { color: var(--text-secondary); }
.hero-title-input {
  font-family: var(--font-display);
  font-size: 28px;
  background: transparent;
  border: none;
  border-bottom: 1px solid var(--accent);
  color: var(--text-primary);
  outline: none;
  padding: 0;
}
.icon-btn { background: none; border: none; color: var(--text-muted); cursor: pointer; padding: 4px; }
.icon-btn:hover { color: var(--accent); }

.primary {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 500;
  color: var(--accent);
  background: rgba(11, 17, 24, 0.6);
  border: 1px solid var(--accent-border);
  border-radius: var(--radius-md);
  padding: 9px 18px;
  cursor: pointer;
  white-space: nowrap;
  transition: border-color var(--transition-fast), background var(--transition-fast);
}
.primary:hover { border-color: var(--accent); background: var(--accent-bg); }

.hero-actions { display: flex; gap: 16px; min-height: 20px; margin: 10px 2px 0; }
.link-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background: none;
  border: none;
  padding: 0;
  font-size: 12px;
  color: var(--text-secondary);
  cursor: pointer;
}
.link-btn:hover:not(:disabled) { color: var(--accent); }
.link-btn:disabled { color: var(--text-muted); cursor: default; }
.link-btn.danger { color: var(--red); }
.link-btn.danger:hover { color: var(--red); text-decoration: underline; }
.spacer { flex: 1; }
.confirm-text { font-size: 12px; color: var(--text-secondary); }

.columns {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
  gap: 32px;
  margin-top: 20px;
}
.col-label {
  font-size: 11px;
  font-weight: 600;
  letter-spacing: .8px;
  text-transform: uppercase;
  color: var(--text-secondary);
  margin: 0 0 8px;
}
.col-label:not(:first-child) { margin-top: 20px; }
.columns :deep(.tid) { margin-bottom: 20px; }
.recap { font-size: 15px; line-height: 1.7; color: var(--text-primary); margin: 0; white-space: pre-line; }
.events { margin: 0; padding-left: 16px; font-size: 14px; line-height: 1.8; color: var(--text-primary); }
.plain { list-style: none; margin: 0; padding: 0; font-size: 14px; line-height: 1.9; color: var(--text-primary); }
.plain .active { color: var(--green); }
.active-tag { font-size: 12px; }
.muted { font-size: 14px; color: var(--text-muted); margin: 0; }
.empty { margin-top: 24px; }
</style>
