<script setup lang="ts">
import { ArrowRight, CalendarPlus, Search, X } from '@lucide/vue'
import type { FollowUp } from '~/types/daggerheart'
import type { EntitySearchResult } from '~/types/entities'
import { highlightParts } from '~/utils/searchMatch'
import { recapFacts, recapParagraphs } from '~/utils/recapFacts'

interface SessionRow {
  id: number
  title: string | null
  vaultSessionSlug: string
  phase: 'prep' | 'ready' | 'run' | 'recap' | 'finished'
  sessionNumber: number | null
  runStartedAt: string | null
  cover: string | null
  scenes: Array<{ slug: string; name: string }>
}

const api = useApi()
const { data: sessions } = await useAsyncData('dashboard-sessions', () => api.get<SessionRow[]>('/api/sessions'))

const ordered = computed(() => [...(sessions.value ?? [])].sort((a, b) => (a.sessionNumber ?? a.id) - (b.sessionNumber ?? b.id)))
const nextUp = computed(() => ordered.value.filter(s => s.phase !== 'finished').at(-1) ?? null)
const lastPlayed = computed(() => ordered.value.filter(s => s.phase === 'finished').at(-1) ?? null)

const lastRecap = ref<{ playerRecap: string | null; stateSnapshot: string | null } | null>(null)
const threads = ref<Array<{ id: number; title: string; description: string | null }>>([])
const carried = ref<FollowUp[]>([])
const sceneArt = ref<string[]>([])

onMounted(async () => {
  const anySession = ordered.value.at(-1)
  const [recap, threadList, assist, scenes] = await Promise.all([
    lastPlayed.value ? api.get<typeof lastRecap.value>(`/api/sessions/${lastPlayed.value.id}/recap`).catch(() => null) : null,
    api.get<typeof threads.value>('/api/threads?status=active').catch(() => []),
    // handoff=1 lists open and deferred follow-ups across every session
    anySession ? api.get<{ followUps: FollowUp[] }>(`/api/sessions/${anySession.id}/assist?handoff=1`).catch(() => null) : null,
    api.get<Array<{ image?: string | null }>>('/api/vault/entities?type=scene').catch(() => []),
  ])
  lastRecap.value = recap
  threads.value = threadList
  carried.value = assist?.followUps ?? []
  sceneArt.value = scenes.map(s => s.image).filter(Boolean).slice(0, 5) as string[]
})

const { request: campaignRegistry } = useCampaignRegistry()
const campaignName = computed(() => {
  const reg = campaignRegistry.data.value
  return reg?.campaigns?.find(c => String(c.id) === reg.settings?.active_campaign_id)?.name ?? 'Your campaign'
})

const played = computed(() => ordered.value.filter(s => s.phase === 'finished').length)
const stats = computed(() => [
  `${played.value} session${played.value === 1 ? '' : 's'} played`,
  threads.value.length && `${threads.value.length} open thread${threads.value.length === 1 ? '' : 's'}`,
  carried.value.length && `${carried.value.length} carried forward`,
].filter(Boolean).join(' · '))

const sessionTitle = (s: SessionRow) => s.title || s.vaultSessionSlug
const sessionLink = (s: SessionRow) => `/sessions/${s.id}/${s.phase === 'ready' ? 'prep' : s.phase}`
const PHASE_LABEL: Record<SessionRow['phase'], { state: string; action: string }> = {
  prep: { state: 'In preparation', action: 'Continue prep' },
  ready: { state: 'Ready to run', action: 'Open prep' },
  run: { state: 'Running now', action: 'Back to the table' },
  recap: { state: 'Recap in progress', action: 'Finish the recap' },
  finished: { state: 'Played', action: 'Read the recap' },
}

const firstParagraph = computed(() => recapParagraphs(lastRecap.value?.playerRecap)[0] ?? '')
const facts = computed(() => recapFacts(lastRecap.value?.stateSnapshot))
const hasRail = computed(() => facts.value.length > 0 || carried.value.length > 0)
const playedOn = (s: SessionRow) => s.runStartedAt ? new Date(s.runStartedAt + 'Z').toLocaleDateString([], { day: 'numeric', month: 'long' }) : ''

// ---- search: results replace the dashboard while a query is typed ----
const query = ref('')
const results = ref<EntitySearchResult[]>([])
const searching = ref(false)
const activeIndex = ref(0)
const searchActive = computed(() => query.value.trim().length >= 2)
let debounce: ReturnType<typeof setTimeout> | null = null
let requestId = 0

watch(query, (value) => {
  if (debounce) clearTimeout(debounce)
  if (value.trim().length < 2) {
    results.value = []
    return
  }
  debounce = setTimeout(async () => {
    const id = ++requestId
    searching.value = true
    try {
      const found = await api.get<EntitySearchResult[]>(`/api/vault/search?q=${encodeURIComponent(value.trim())}`)
      if (id === requestId) {
        results.value = found
        activeIndex.value = 0
      }
    } finally {
      if (id === requestId) searching.value = false
    }
  }, 180)
})

const slideOver = useSlideOver()
function openResult(r: EntitySearchResult) {
  // session notes carry their DB id in frontmatter; their home is the finished page, not the slide-over
  if (r.entityType === 'session' && r.data.session) return navigateTo(`/sessions/${r.data.session}/finished`)
  slideOver.open(r.entityType, r.slug)
}

function onSearchKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    query.value = ''
  } else if (e.key === 'ArrowDown' && results.value.length) {
    e.preventDefault()
    activeIndex.value = (activeIndex.value + 1) % results.value.length
  } else if (e.key === 'ArrowUp' && results.value.length) {
    e.preventDefault()
    activeIndex.value = (activeIndex.value - 1 + results.value.length) % results.value.length
  } else if (e.key === 'Enter' && results.value[activeIndex.value]) {
    openResult(results.value[activeIndex.value]!)
  }
}

const FIELD_LABELS: Record<string, string> = { body: 'notes', tags: 'tags' }
const fieldLabel = (field: string) => FIELD_LABELS[field] ?? field.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').toLowerCase()
// session notes get their slug as name; their real name is the title
const resultName = (r: EntitySearchResult) => String((r.entityType === 'session' && r.data.title) || r.data.name || r.slug)
</script>

<template>
  <div class="ui-page">
    <PageHero eyebrow="Dashboard" :title="campaignName" :stats="stats" :backdrop="sceneArt">
      <template #action>
        <NuxtLink to="/sessions" class="ui-btn-outline"><CalendarPlus :size="14" /> Sessions</NuxtLink>
      </template>
      <label class="search-field">
        <Search :size="15" class="search-icon" />
        <input
          v-model="query"
          type="search"
          placeholder="Search the world: NPCs, places, factions, lore, scenes…"
          aria-label="Search the world"
          :aria-activedescendant="searchActive && results[activeIndex] ? `search-result-${activeIndex}` : undefined"
          @keydown="onSearchKeydown"
        />
        <button v-if="query" type="button" class="search-clear" aria-label="Clear search" @click="query = ''"><X :size="14" /></button>
      </label>
    </PageHero>

    <section v-if="searchActive" class="search-results" aria-live="polite">
      <h2 class="ui-section-heading">
        <span v-if="searching && !results.length">Searching…</span>
        <span v-else>{{ results.length }} match{{ results.length === 1 ? '' : 'es' }} for “{{ query.trim() }}”</span>
        <span class="ui-section-meta">↑↓ to move · Enter to open · Esc to clear</span>
      </h2>
      <p v-if="!searching && !results.length" class="ui-muted">Nothing in the vault mentions that.</p>
      <ul class="result-list" role="listbox">
        <li
          v-for="(r, i) in results"
          :id="`search-result-${i}`"
          :key="`${r.entityType}-${r.slug}`"
          role="option"
          :aria-selected="i === activeIndex"
          class="result ui-divider"
          :class="{ active: i === activeIndex }"
          @mouseenter="activeIndex = i"
          @click="openResult(r)"
        >
          <span class="result-type ui-label" :style="{ color: `var(--entity-${r.entityType}, var(--accent))` }">{{ r.entityType }}</span>
          <span class="result-main">
            <span class="result-name">
              <template v-for="(part, j) in highlightParts(resultName(r), query)" :key="j"><mark v-if="part.hit">{{ part.text }}</mark><template v-else>{{ part.text }}</template></template>
            </span>
            <span v-if="r.match && r.match.field !== 'name'" class="result-snippet">
              <span class="result-field ui-label">{{ fieldLabel(r.match.field) }}</span>
              <template v-for="(part, j) in highlightParts(r.match.snippet, query)" :key="j"><mark v-if="part.hit">{{ part.text }}</mark><template v-else>{{ part.text }}</template></template>
            </span>
          </span>
        </li>
      </ul>
    </section>

    <div v-else :class="hasRail ? 'ui-two-col' : 'dashboard-single'">
      <div class="main">
        <section>
          <h2 class="ui-section-heading">Next up</h2>
          <NuxtLink v-if="nextUp" :to="sessionLink(nextUp)" class="ui-art-row session-row" :class="{ 'no-art': !nextUp.cover }">
            <div v-if="nextUp.cover" class="ui-art-strip" :style="{ backgroundImage: `url(&quot;${nextUp.cover}&quot;)` }" />
            <div class="ui-art-text">
              <div class="ui-art-top">
                <h3 class="ui-art-name">{{ sessionTitle(nextUp) }}</h3>
                <span class="ui-chip ui-chip-accent" :class="`phase-${nextUp.phase}`">{{ PHASE_LABEL[nextUp.phase].state }}</span>
              </div>
              <div class="ui-art-meta session-scenes">
                <template v-if="nextUp.scenes.length">{{ nextUp.scenes.map(s => s.name).join(' · ') }}</template>
                <template v-else>No scenes prepared yet</template>
              </div>
              <span class="row-action">{{ PHASE_LABEL[nextUp.phase].action }} <ArrowRight :size="12" /></span>
            </div>
          </NuxtLink>
          <div v-else class="empty-row">
            <span>Nothing in progress.</span>
            <NuxtLink to="/sessions" class="ui-btn-outline"><CalendarPlus :size="14" /> Plan the next session</NuxtLink>
          </div>
        </section>

        <section v-if="lastPlayed">
          <h2 class="ui-section-heading">
            Last time
            <span class="ui-section-meta">{{ sessionTitle(lastPlayed) }}<template v-if="playedOn(lastPlayed)"> · {{ playedOn(lastPlayed) }}</template></span>
          </h2>
          <p v-if="firstParagraph" class="ui-prose">{{ firstParagraph }}</p>
          <p v-else class="ui-muted">No recap was written for this session.</p>
          <NuxtLink :to="`/sessions/${lastPlayed.id}/finished`" class="text-link">Read the full recap <ArrowRight :size="12" /></NuxtLink>
        </section>
        <section>
          <h2 class="ui-section-heading">Open threads</h2>
          <ul v-if="threads.length" class="thread-list">
            <li v-for="t in threads" :key="t.id" class="ui-divider">
              <strong>{{ t.title }}</strong>
              <span v-if="t.description">{{ t.description }}</span>
            </li>
          </ul>
          <p v-else class="ui-muted">No open threads.</p>
        </section>
      </div>

      <aside v-if="hasRail" class="ui-rail">
        <div v-if="facts.length" class="rail-block">
          <div class="ui-label ui-label-accent">Where things stand</div>
          <dl class="ui-facts">
            <div v-for="(fact, i) in facts" :key="i">
              <dt v-if="fact.label">{{ fact.label }}</dt>
              <dd>{{ fact.value }}</dd>
            </div>
          </dl>
        </div>

        <div v-if="carried.length" class="rail-block">
          <div class="ui-label ui-label-accent">Carried forward</div>
          <ul class="rail-list">
            <li v-for="f in carried" :key="f.id">
              <strong>{{ f.content }}</strong>
              <span>{{ f.kind }} · {{ f.status === 'deferred' ? 'next session' : 'still open' }}</span>
            </li>
          </ul>
        </div>
      </aside>
    </div>
  </div>
</template>

<style scoped>
/* layout and dashboard-only pieces; shared looks live in assets/css/ui.css */
.search-field {
  display: flex; align-items: center; gap: 10px; margin-top: 20px; padding: 8px 0;
  border-bottom: 1px solid var(--border); transition: border-color var(--transition-fast);
}
.search-field:focus-within { border-bottom-color: var(--accent); }
.search-icon { color: var(--accent); opacity: 0.6; flex-shrink: 0; }
.search-field input {
  flex: 1; min-width: 0; padding: 0; background: none; border: none; box-shadow: none;
  color: var(--text-primary); font-size: 15px;
}
.search-field input:focus { outline: none; border: none; box-shadow: none; }
.search-field input::placeholder { color: var(--text-muted); }
.search-field input::-webkit-search-cancel-button { -webkit-appearance: none; appearance: none; }
.search-clear { display: inline-flex; padding: 2px; background: none; border: none; color: var(--text-muted); cursor: pointer; }
.search-clear:hover { color: var(--accent); }

.result-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
.result {
  display: grid; grid-template-columns: 90px minmax(0, 1fr); gap: 14px; align-items: baseline;
  padding: 12px 8px; cursor: pointer; transition: background var(--transition-fast);
}
.result.active { background: var(--accent-bg); }
.result-main { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.result-name { font-family: var(--font-display); font-size: 18px; color: var(--text-primary); }
.result-snippet { font-size: 13px; line-height: 1.55; color: var(--text-secondary); }
.result-field { margin-right: 8px; }
.result mark { background: color-mix(in srgb, var(--accent) 28%, transparent); color: var(--text-primary); border-radius: 2px; padding: 0 1px; }

.ui-two-col > div, .dashboard-single, .dashboard-single > .main { display: flex; flex-direction: column; gap: 8px; }
.session-row { --art-row-h: 120px; }
.session-scenes { color: var(--text-secondary); }
.ui-chip.phase-run { color: var(--red); border-color: color-mix(in srgb, var(--red) 40%, transparent); }
.ui-chip.phase-recap { color: var(--purple); border-color: color-mix(in srgb, var(--purple) 40%, transparent); }
.row-action, .text-link { display: inline-flex; align-items: center; gap: 4px; font-size: 12px; color: var(--accent); text-decoration: none; }
.row-action { margin-top: 4px; }
.text-link:hover { text-decoration: none; opacity: 0.8; }
.empty-row { display: flex; align-items: center; flex-wrap: wrap; row-gap: 8px; gap: 14px; padding: 4px 0; color: var(--text-muted); font-size: 13px; }

.thread-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
.thread-list li { display: flex; flex-direction: column; gap: 3px; padding: 12px 0; }
.thread-list strong { font-family: var(--font-display); font-size: 17px; font-weight: 400; color: var(--text-primary); }
.thread-list span { font-size: 12px; line-height: 1.55; color: var(--text-secondary); }
.ui-rail > div { display: flex; flex-direction: column; gap: 10px; }
.rail-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 12px; }
.rail-list li { display: flex; flex-direction: column; gap: 2px; }
.rail-list strong { font-family: var(--font-display); font-size: 15px; font-weight: 400; color: var(--text-primary); }
.rail-list span {
  font-size: 12px; line-height: 1.5; color: var(--text-secondary);
  display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
}

@media (max-width: 600px) {
  .result { grid-template-columns: minmax(0, 1fr); gap: 2px; }
}
@container page (max-width: 560px) {
  .result { grid-template-columns: minmax(0, 1fr); gap: 2px; }
}
</style>
