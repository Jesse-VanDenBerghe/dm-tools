<script setup lang="ts">
import { Clapperboard, Swords, Clock, Search } from '@lucide/vue'
import type { QuickNoteKind, DeathMoveType } from '~/types/daggerheart'

const route = useRoute()
const api = useApi()
const sessionId = Number(route.params.id)

const { data: session } = await useAsyncData(`session-${sessionId}`, () =>
  api.get<Record<string, unknown>>(`/api/sessions/${sessionId}`)
)

const slideOver = useSlideOver()
const activeTab = ref<'scene' | 'combat'>('scene')
const entityBrowserOpen = ref(false)
const runError = ref('')

const { events, addEvent, addFreeNote, refresh: refreshTimeline } = useTimeline(sessionId)
const { state: combatState, combatants, startCombat, endCombat, addCombatant, updateCombatant, removeCombatant, refresh: refreshCombat, ensureState, updateTokens } = useCombat(sessionId)
const { activeSceneSlug, sceneData, linkedEntities, activateScene, deactivateScene, refresh: refreshScene } = useActiveScene(sessionId)

const beatsSlug = computed(() => activeSceneSlug.value ?? '')
const { beats, beatOutcomes, sceneOutcomes, beatUsage, markUsed, unmarkUsed, refresh: refreshBeats } = useBeats(beatsSlug, sessionId)

const { blocks: flowBlocks, refresh: refreshFlow } = useSessionFlow(sessionId)

const { pcs: partyPcs, refresh: refreshParty } = usePartyRoster()
const { state: assistState, refresh: refreshAssist, act: assistAction } = useDaggerheartAssist(sessionId)

const INITIALS_COLORS = ['#5a9aaa', '#d0985c', '#9080b8', '#508a70', '#b86050']

function pcInitials(pc: { data: Record<string, unknown>; slug: string }): string {
  const name = String(pc.data.name ?? pc.slug)
  const parts = name.split(/\s+/)
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase()
  return name.slice(0, 2).toUpperCase()
}

function pcInitialsColor(index: number): string {
  return INITIALS_COLORS[index % INITIALS_COLORS.length]
}

function pcImageUrl(pc: { data: Record<string, unknown>; slug: string }): string | null {
  if (!pc.data.image) return null
  return `/api/vault/pc/${pc.slug}/image/${pc.data.image}`
}

const combatSyncTrigger = useState('combatSyncTrigger', () => 0)
watch(combatSyncTrigger, () => Promise.all([refreshCombat(), refreshParty()]))

import type { VaultScene } from '~/types/entities'

interface RecentEntity {
  slug: string
  type: string
  name: string
}

const flowSceneDataMap = ref<Record<string, VaultScene>>({})
const completedScenes = ref<Set<string>>(new Set())
const sceneOutcomesMap = ref<Record<string, string>>({})
const recentEntities = ref<RecentEntity[]>([])

const sessionClock = ref('00:00')
let clockStart: number | null = null
let clockInterval: ReturnType<typeof setInterval> | null = null

function startClock() {
  clockStart = Date.now()
  clockInterval = setInterval(() => {
    if (!clockStart) return
    const elapsed = Math.floor((Date.now() - clockStart) / 1000)
    const h = String(Math.floor(elapsed / 3600)).padStart(2, '0')
    const m = String(Math.floor((elapsed % 3600) / 60)).padStart(2, '0')
    sessionClock.value = `${h}:${m}`
  }, 1000)
}

onMounted(async () => {
  await ensureState(sessionId)
  await Promise.all([
    refreshTimeline(),
    refreshCombat(),
    refreshScene(),
    refreshFlow(),
    refreshParty(),
    refreshAssist(),
  ])
  if (activeSceneSlug.value) {
    await refreshBeats()
  }
  await loadFlowSceneData()
  startClock()
})

onUnmounted(() => {
  if (clockInterval) clearInterval(clockInterval)
})

async function loadFlowSceneData() {
  const slugs = flowBlocks.value.filter(b => b.sceneSlug).map(b => b.sceneSlug!)
  const unique = [...new Set(slugs)]
  const results = await Promise.all(
    unique.map(slug => api.get<VaultScene>(`/api/vault/scene/${slug}`).catch(() => null))
  )
  const map: Record<string, VaultScene> = {}
  results.forEach((res, i) => {
    const slug = unique[i]
    if (res && slug) map[slug] = res
  })
  flowSceneDataMap.value = map
}

async function handleActivateScene(sceneSlug: string, sceneName: string) {
  await activateScene(sceneSlug, sceneName)
  await Promise.all([refreshTimeline(), refreshAssist()])
  await refreshBeats()
}

async function handleDeactivateScene(outcome: string) {
  const slug = activeSceneSlug.value!
  const name = sceneData.value ? String(sceneData.value.data.name ?? sceneData.value.slug) : ''
  completedScenes.value.add(slug)
  if (outcome) sceneOutcomesMap.value[slug] = outcome
  await deactivateScene(outcome, name)
  await Promise.all([refreshTimeline(), refreshAssist()])
}

async function handleCancelScene() {
  await api.post(`/api/sessions/${sessionId}/cancel-scene`, {})
  activeSceneSlug.value = null
  await Promise.all([refreshTimeline(), refreshAssist()])
}

async function handleBeatUsed(beatId: number, outcomeId?: number, customOutcome?: string) {
  const beat = beats.value.find(b => b.id === beatId)
  const content = beat?.description ?? 'Beat used'
  await markUsed(beatId, { outcomeId, customOutcome })

  if (outcomeId) {
    const outcome = beatOutcomes.value[beatId]?.find(o => o.id === outcomeId)
    await addEvent({ eventType: 'beat_outcome', content: `${content} -- ${outcome?.description ?? ''}`, beatId })
  } else if (customOutcome) {
    await addEvent({ eventType: 'beat_outcome', content: `${content} -- ${customOutcome}`, beatId })
  } else {
    await addEvent({ eventType: 'beat', content, beatId })
  }
}

async function handleBeatUnused(beatId: number) {
  await unmarkUsed(beatId)
  await refreshTimeline()
}

async function handleEntityAction(payload: { eventType: string; content: string; entityRef: string; entityType: string }) {
  await addEvent(payload)
  // Track recently used entities (keep last 6, deduplicated by entityRef)
  const existing = recentEntities.value.find(e => e.slug === payload.entityRef)
  if (!existing) {
    const name = payload.entityRef
    recentEntities.value = [{ slug: payload.entityRef, type: payload.entityType, name }, ...recentEntities.value].slice(0, 6)
  }
}

function handleSearch() {
  entityBrowserOpen.value = true
}

async function handleStartCombat() {
  await startCombat()
  await refreshTimeline()
  activeTab.value = 'combat'
}

async function handleEndCombat() {
  await endCombat()
  await refreshCombat()
  await refreshTimeline()
  activeTab.value = 'scene'
}

async function handleUpdateCombatant(id: number, updates: Partial<{ currentHp: number; currentStress: number; armorSlotsUsed: number; conditions: string; currentHope: number }>) {
  await updateCombatant(id, updates)
  await refreshTimeline()
  await refreshParty()
}

async function handleDeleteEvent(eventId: number) {
  await api.del(`/api/sessions/${sessionId}/timeline/${eventId}`)
  await refreshTimeline()
}

async function handleStructuredNote(input: {
  content: string
  noteKind: QuickNoteKind
  followUp: boolean
  entities: Array<{ entityType: string; entitySlug: string }>
}) {
  runError.value = ''
  try {
    await addEvent({
      eventType: input.noteKind === 'note' ? 'free_note' : `note_${input.noteKind}`,
      ...input,
    })
    await refreshAssist()
  } catch (err) {
    runError.value = err instanceof Error ? err.message : 'Could not capture timeline note'
  }
}

async function handleAssistAction(action: string, payload: Record<string, unknown>) {
  runError.value = ''
  try {
    await assistAction(action, payload)
    await Promise.all([refreshTimeline(), refreshCombat()])
  } catch (err) {
    runError.value = err instanceof Error ? err.message : 'Live-session action failed'
  }
}

async function handleResolveFollowUp(followUpId: number) {
  await handleAssistAction('follow-up-status', { followUpId, status: 'resolved' })
}

async function handleDamage(combatantId: number, damage: number, stressDamage: number, useArmor: boolean) {
  await handleAssistAction('damage', { combatantId, damage, stressDamage, useArmor })
}

async function handleDeathMove(combatantId: number, move: DeathMoveType, outcome: string, scar: string, retired: boolean) {
  await handleAssistAction('death-move', { combatantId, move, outcome, scar, retired })
}

async function handleFearChange(val: number) {
  await updateTokens({ fear: val })
  await Promise.all([refreshCombat(), refreshTimeline()])
}

async function handleTokenUpdate(updates: { fear?: number; hope?: number; round?: number }) {
  await updateTokens(updates)
  await refreshTimeline()
}

function pcExperiences(pc: { data: Record<string, unknown> }): string[] {
  const value = pc.data.experiences
  if (Array.isArray(value)) return value.map(String)
  if (typeof value === 'string') return value.split(/[,;\n]/).map(v => v.trim()).filter(Boolean)
  return []
}
</script>

<template>
  <div class="run-page">
    <Teleport to="#page-title">
      <div class="topbar-left">
        <PhaseNav :session-id="sessionId" current-phase="run" />
      </div>
      <div class="topbar-center">
        <span class="topbar-eyebrow">Session</span>
        <h1 class="topbar-h1">{{ session?.vaultSessionSlug ?? 'Untitled' }}</h1>
      </div>
    </Teleport>

    <div v-if="runError" class="run-error" role="alert">
      {{ runError }}
      <button @click="runError = ''">Dismiss</button>
    </div>

    <div v-if="partyPcs.length" class="party-strip">
      <button
        v-for="(pc, i) in partyPcs"
        :key="pc.slug"
        class="pc-slot"
        @click="slideOver.open('pc', pc.slug)"
      >
        <img
          v-if="pcImageUrl(pc)"
          :src="pcImageUrl(pc)!"
          :alt="String(pc.data.name ?? pc.slug)"
          class="pc-avatar"
        />
        <span
          v-else
          class="pc-initials"
          :style="{
            color: pcInitialsColor(i),
            borderColor: pcInitialsColor(i) + '59',
            background: pcInitialsColor(i) + '1f',
          }"
        >{{ pcInitials(pc) }}        </span>
        <span class="pc-info">
          <span class="pc-info-name">{{ pc.data.name ?? pc.slug }}</span>
          <span v-if="pc.data.class" class="pc-info-class">
            {{ pc.data.class }}<template v-if="pc.data.subclass"> ({{ pc.data.subclass }})</template><template v-if="pc.data.max_hp"> &middot; {{ pc.data.max_hp }} HP / {{ pc.data.max_stress ?? '?' }} Stress</template>
          </span>
          <span class="pc-daggerheart-line">
            Hope {{ Math.min(6, Number(pc.data.current_hope ?? pc.data.hope) || 0) }}/6
            <template v-if="pcExperiences(pc).length"> · {{ pcExperiences(pc).join(' · ') }}</template>
          </span>
        </span>
      </button>
    </div>

    <div class="fear-bar">
      <FearTracker
        :fear="combatState?.fear ?? 0"
        @update-fear="handleFearChange"
      />
    </div>

    <div class="run-layout">
      <!-- Left column: Scene / Combat -->
      <div class="run-main">
        <div class="tab-bar">
          <button class="tab-btn" :class="{ active: activeTab === 'scene' }" @click="activeTab = 'scene'">
            <Clapperboard :size="14" /> Scene
          </button>
          <button class="tab-btn" :class="{ active: activeTab === 'combat' }" @click="activeTab = 'combat'">
            <Swords :size="14" /> Combat
          </button>
          <button class="tab-btn search-btn" :class="{ active: entityBrowserOpen }" @click="entityBrowserOpen = !entityBrowserOpen">
            <Search :size="13" /> Entities
          </button>
          <div class="session-clock">
            <Clock :size="12" />
            <span>{{ sessionClock }}</span>
          </div>
        </div>

        <div v-if="activeTab === 'scene'" class="tab-content">
          <SceneGallery v-if="activeSceneSlug && sceneData" :slug="activeSceneSlug" mode="run" class="run-gallery" />
          <RunSceneView
            v-if="activeSceneSlug && sceneData"
            :scene-data="sceneData"
            :linked-entities="linkedEntities"
            :beats="beats"
            :beat-outcomes="beatOutcomes"
            :beat-usage="beatUsage"
            :scene-outcomes="sceneOutcomes"
            @entity-action="handleEntityAction"
            @beat-used="handleBeatUsed"
            @beat-unused="handleBeatUnused"
            @deactivate="handleDeactivateScene"
            @cancel="handleCancelScene"
          />
          <RunScenelessView
            v-else
            :flow-blocks="flowBlocks"
            :scene-data-map="flowSceneDataMap"
            :completed-scenes="completedScenes"
            :scene-outcomes-map="sceneOutcomesMap"
            :recent-entities="recentEntities"
            @activate-scene="handleActivateScene"
            @entity-action="handleEntityAction"
            @search="handleSearch"
            @open-scene="(slug: string) => slideOver.open('scene', slug)"
          />
        </div>

        <div v-else class="tab-content">
          <RunCombatTracker
            :state="combatState"
            :combatants="combatants"
            @start-combat="handleStartCombat"
            @end-combat="handleEndCombat"
            @update-tokens="handleTokenUpdate"
            @add-combatant="addCombatant"
            @update-combatant="handleUpdateCombatant"
            @remove-combatant="removeCombatant"
            @apply-damage="handleDamage"
            @death-move="handleDeathMove"
          />
        </div>
        <RunEntityBrowser
          :visible="entityBrowserOpen"
          @close="entityBrowserOpen = false"
          @open="(type: string, slug: string) => { slideOver.open(type, slug); entityBrowserOpen = false }"
          @pin="(entity) => handleAssistAction('watch-create', { kind: 'entity', label: entity.name, entityType: entity.type, entitySlug: entity.slug })"
        />
      </div>

      <!-- Right column: Timeline -->
      <div class="run-panel">
        <div class="timeline-region">
          <RunTimeline
            :events="events"
            :follow-ups="assistState.followUps"
            @add-note="handleStructuredNote"
            @delete-event="handleDeleteEvent"
            @resolve-follow-up="handleResolveFollowUp"
          />
        </div>
        <div class="assist-region">
          <RunAssistPanel
            :state="assistState"
            :combatants="combatants"
            :pc-count="partyPcs.length"
            @action="handleAssistAction"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.run-page { padding: 0; height: 100%; display: flex; flex-direction: column; }
.run-error {
  display: flex; justify-content: space-between; align-items: center;
  padding: 6px 20px; background: rgba(200, 80, 96, .1); color: var(--red);
  border-bottom: 1px solid rgba(200, 80, 96, .25); font-size: 11px;
}
.run-error button { border: none; background: none; color: inherit; cursor: pointer; font: inherit; }

.topbar-left { position: absolute; left: 20px; top: 50%; transform: translateY(-50%); }
.topbar-center { display: flex; flex-direction: column; align-items: center; flex: 1; }
.topbar-eyebrow { font-size: 9px; text-transform: uppercase; letter-spacing: 3px; color: var(--accent); opacity: 0.6; }
.topbar-h1 { font-family: var(--font-display); font-size: 24px; font-weight: 400; color: var(--text-primary); margin: 0; letter-spacing: 0.5px; }
.session-clock {
  display: flex;
  align-items: center;
  gap: 5px;
  color: var(--text-muted);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  margin-left: auto;
}

.fear-bar {
  padding: 4px 20px;
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
}

.run-layout { display: flex; gap: 0; flex: 1; min-height: 0; }

.run-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  position: relative;
}
.run-main::after {
  content: '';
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  width: 1px;
  background: linear-gradient(180deg, rgba(208, 152, 92, 0.35), transparent 80%);
}

.tab-bar {
  display: flex;
  gap: 0;
  padding: 0 20px;
  flex-shrink: 0;
  position: relative;
}
.tab-bar::after {
  content: '';
  position: absolute;
  bottom: 0;
  left: 20px;
  right: 20px;
  height: 1px;
  background: linear-gradient(90deg, rgba(208, 152, 92, 0.3), transparent 80%);
}

.tab-btn {
  background: none;
  border: none;
  border-bottom: 2px solid transparent;
  color: var(--text-muted);
  font-size: 13px;
  padding: 10px 16px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  transition: color var(--transition-fast), border-color var(--transition-fast);
}
.tab-btn:hover { color: var(--text-secondary); }
.tab-btn.active { color: var(--accent); border-bottom-color: var(--accent); }

.tab-content {
  flex: 1;
  overflow-y: auto;
  padding: 20px 24px;
}

.run-panel {
  width: 360px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  min-height: 0;
}
.timeline-region { flex: 1; min-height: 260px; overflow: hidden; }
.assist-region { max-height: 43%; overflow-y: auto; flex-shrink: 0; }

.party-strip {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 8px 20px;
  flex-shrink: 0;
}

.pc-slot {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 10px;
  border-radius: var(--radius-md);
  cursor: pointer;
  background: none;
  border: none;
  font-family: inherit;
  transition: background var(--transition-fast);
}
.pc-slot:hover { background: var(--bg-hover); }

.pc-avatar {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  flex-shrink: 0;
  object-fit: cover;
  border: 1.5px solid rgba(107, 143, 168, 0.3);
  transition: border-color var(--transition-fast);
}
.pc-slot:hover .pc-avatar { border-color: rgba(107, 143, 168, 0.6); }

.pc-initials {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.5px;
  border: 1.5px solid;
  transition: filter var(--transition-fast);
}
.pc-slot:hover .pc-initials { filter: brightness(1.2); }

.pc-info {
  display: flex;
  flex-direction: column;
  gap: 1px;
  text-align: left;
}
.pc-info-name {
  font-size: 12px;
  font-weight: 500;
  color: var(--text-primary);
  line-height: 1.2;
}
.pc-info-class {
  font-size: 9px;
  color: var(--text-muted);
  text-transform: uppercase;
  letter-spacing: 0.5px;
  line-height: 1.2;
}
.pc-daggerheart-line {
  color: var(--text-muted);
  font-size: 9px;
  max-width: 240px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.search-btn { margin-left: 6px; }
.run-gallery { margin-bottom: 16px; }
</style>
