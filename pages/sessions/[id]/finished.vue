<script setup lang="ts">
import { CalendarPlus, Gauge, HeartPulse, Swords, Zap } from '@lucide/vue'
import type { TimelineEvent } from '~/server/utils/db'
import { recapFacts, recapParagraphs } from '~/utils/recapFacts'

const route = useRoute()
const api = useApi()
const sessionId = Number(route.params.id)

const { data: session } = await useAsyncData(`session-${sessionId}`, () =>
  api.get<{ title?: string | null; sessionNumber?: number | null; vaultSessionSlug?: string }>(`/api/sessions/${sessionId}`)
)

const recap = ref<{ playerRecap: string | null; stateSnapshot: string | null }>({ playerRecap: null, stateSnapshot: null })
const events = ref<TimelineEvent[]>([])
const scenes = ref<Array<{ slug: string; data: Record<string, unknown>; image?: string | null }>>([])

onMounted(async () => {
  const [recapData, timelineData, sceneData] = await Promise.all([
    api.get<{ playerRecap: string | null; stateSnapshot: string | null }>(`/api/sessions/${sessionId}/recap`),
    api.get<TimelineEvent[]>(`/api/sessions/${sessionId}/timeline`),
    api.get<typeof scenes.value>('/api/vault/entities?type=scene').catch(() => []),
  ])
  recap.value = recapData
  events.value = timelineData.filter(e => !e.deleted)
  scenes.value = sceneData
})

const { request: campaignRegistry } = useCampaignRegistry()
const campaignName = computed(() => {
  const reg = campaignRegistry.data.value
  return reg?.campaigns?.find(c => String(c.id) === reg.settings?.active_campaign_id)?.name ?? ''
})

const text = (e: TimelineEvent) => e.editedContent ?? e.content
const toDate = (s: string) => new Date(s + 'Z')
const formatTime = (s: string) => toDate(s).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
function formatDuration(from: string, to: string) {
  const mins = Math.max(0, Math.round((toDate(to).getTime() - toDate(from).getTime()) / 60000))
  return mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m`
}

// ---- recap text ----
const recapParas = computed(() => recapParagraphs(recap.value.playerRecap))
const snapshotFacts = computed(() => recapFacts(recap.value.stateSnapshot))

// ---- timeline grouped by scene ----
interface SceneGroup { key: string; title: string; slug: string | null; outcome: string; start: string | null; end: string | null; events: TimelineEvent[] }

// events after a scene closes stay with it (missed moments added in recap land there) until the next scene starts
const groups = computed<SceneGroup[]>(() => {
  const out: SceneGroup[] = []
  let current: SceneGroup | null = null
  for (const e of events.value) {
    if (e.eventType === 'scene_activated') {
      current = { key: `scene-${e.id}`, title: text(e), slug: e.sceneSlug, outcome: '', start: e.createdAt, end: null, events: [] }
      out.push(current)
      continue
    }
    if (!current) {
      current = { key: 'opening', title: 'Before the first scene', slug: null, outcome: '', start: null, end: null, events: [] }
      out.push(current)
    }
    current.slug ??= e.sceneSlug
    if (e.eventType === 'scene_closed') {
      current.outcome = text(e).split(' -- ').slice(1).join(' -- ')
      current.end = e.createdAt
    } else {
      current.events.push(e)
    }
  }
  return out
})

function sceneArt(group: SceneGroup): string | null {
  const scene = scenes.value.find(s => s.slug === group.slug) ?? scenes.value.find(s => s.data.name === group.title)
  return scene?.image ?? null
}

const backdrop = computed(() => groups.value.map(sceneArt).filter(Boolean).slice(0, 5) as string[])

const stats = computed(() => {
  const all = events.value
  const sceneCount = all.filter(e => e.eventType === 'scene_activated').length
  const combats = all.filter(e => e.eventType === 'combat_started').length
  const notes = all.filter(e => e.eventType === 'free_note').length
  return [
    sceneCount && `${sceneCount} scene${sceneCount === 1 ? '' : 's'}`,
    combats && `${combats} combat${combats === 1 ? '' : 's'}`,
    notes && `${notes} notes`,
    all.length > 1 && formatDuration(all[0]!.createdAt, all.at(-1)!.createdAt),
  ].filter(Boolean).join(' · ')
})

const eyebrow = computed(() => [
  session.value?.sessionNumber ? `Session ${session.value.sessionNumber}` : '',
  campaignName.value,
  playedOn.value ? `Played ${playedOn.value}` : '',
].filter(Boolean).join(' · '))

const playedOn = computed(() => events.value[0] ? toDate(events.value[0].createdAt).toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' }) : '')

const ROW_ICONS: Record<string, unknown> = {
  combat_started: Swords,
  combat_ended: Swords,
  combat_attack: Swords,
  combat_action: Zap,
  combatant_down: Swords,
  combatant_changed: HeartPulse,
  condition_changed: HeartPulse,
  fear_changed: Gauge,
}
</script>

<template>
  <div class="ui-page">
    <Teleport to="#page-title">
      <div class="topbar-left">
        <PhaseNav :session-id="sessionId" current-phase="finished" />
      </div>
    </Teleport>

    <PageHero :eyebrow="eyebrow" :title="session?.title || session?.vaultSessionSlug || 'Untitled session'" :stats="stats" :backdrop="backdrop">
      <template #action>
        <NuxtLink to="/sessions" class="ui-btn-outline">
          <CalendarPlus :size="14" /> Plan the next session
        </NuxtLink>
      </template>
    </PageHero>

    <div v-if="recapParas.length || snapshotFacts.length" class="ui-two-col">
      <section v-if="recapParas.length" class="recap">
        <h2 class="ui-section-heading">Player recap</h2>
        <p v-for="(p, i) in recapParas" :key="i" class="ui-prose">{{ p }}</p>
      </section>
      <aside v-if="snapshotFacts.length" class="ui-rail">
        <div class="ui-label ui-label-accent">Where things stand</div>
        <dl class="ui-facts">
          <div v-for="(fact, i) in snapshotFacts" :key="i">
            <dt v-if="fact.label">{{ fact.label }}</dt>
            <dd>{{ fact.value }}</dd>
          </div>
        </dl>
      </aside>
    </div>

    <section v-if="groups.length" class="story">
      <h2 class="ui-section-heading">
        How it went
      </h2>

      <article v-for="group in groups" :key="group.key" class="scene">
        <div class="ui-art-row scene-row" :class="{ 'no-art': !sceneArt(group) }">
          <div v-if="sceneArt(group)" class="ui-art-strip" :style="{ backgroundImage: `url(&quot;${sceneArt(group)}&quot;)` }" />
          <div class="ui-art-text">
            <div class="ui-art-top">
              <h3 class="ui-art-name">{{ group.title }}</h3>
              <span v-if="group.start" class="ui-art-aside">
                {{ formatTime(group.start) }}<template v-if="group.end"> · {{ formatDuration(group.start, group.end) }}</template>
              </span>
            </div>
            <div v-if="group.outcome" class="ui-art-meta">{{ group.outcome }}</div>
          </div>
        </div>

        <ol v-if="group.events.length" class="beats">
          <li v-for="e in group.events" :key="e.id" class="beat" :class="`beat-${e.eventType}`">
            <span class="beat-time">{{ formatTime(e.createdAt) }}</span>
            <component :is="ROW_ICONS[e.eventType]" v-if="ROW_ICONS[e.eventType]" :size="12" class="beat-icon" />
            <span v-else class="beat-dot" aria-hidden="true" />
            <span class="beat-text">{{ text(e) }}</span>
          </li>
        </ol>
      </article>
    </section>
  </div>
</template>

<style scoped>
/* finished-page-only pieces; shared looks live in assets/css/ui.css */
.topbar-left { position: absolute; left: 20px; top: 50%; transform: translateY(-50%); }
.ui-rail { gap: 14px; }

/* timeline: scenes as art rows, beats underneath, aligned with the row text */
.story { margin-top: 18px; }
.scene { --art-row-h: 96px; --beat-indent: calc(var(--art-row-h) * 2.7 + 8px); display: flex; flex-direction: column; }
.scene-row { --art-row-h: 96px; }
.scene-row.no-art .ui-art-text { margin-left: calc(var(--art-row-h) * 2.7); padding: 12px 0; }
.scene-row.no-art .ui-art-name { color: var(--text-secondary); font-size: 16px; }

.beats { list-style: none; margin: 0; padding: 10px 0 18px var(--beat-indent); display: flex; flex-direction: column; gap: 7px; }
.beat { display: flex; align-items: baseline; gap: 10px; font-size: 13px; line-height: 1.5; }
.beat-time { flex-shrink: 0; min-width: 56px; font-size: 10px; color: var(--text-muted); font-variant-numeric: tabular-nums; }
.beat-icon { flex-shrink: 0; align-self: center; color: var(--text-muted); }
.beat-dot { flex-shrink: 0; align-self: center; width: 12px; display: inline-flex; justify-content: center; }
.beat-dot::before { content: ''; width: 4px; height: 4px; border-radius: 50%; background: var(--accent); opacity: 0.6; }
.beat-text { color: var(--text-secondary); min-width: 0; }
.beat-free_note .beat-text { color: var(--text-primary); }
.beat-combat_started .beat-icon, .beat-combat_started .beat-text { color: var(--red); }
.beat-combat_ended .beat-icon, .beat-combat_ended .beat-text { color: var(--green); }
.beat-combatant_changed .beat-text, .beat-condition_changed .beat-text, .beat-fear_changed .beat-text { color: var(--text-muted); font-size: 12px; }

@media (max-width: 600px) {
  .scene-row.no-art .ui-art-text { margin-left: 0; }
  .beats { padding-left: 0; }
}
</style>
