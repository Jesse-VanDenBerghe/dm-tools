<script setup lang="ts">
import { Clapperboard, Swords, Clock, Wrench, Plus, List, Map as MapIcon, Eye, Monitor } from '@lucide/vue'
import type { QuickNoteKind, DeathMoveType, SessionReference } from '~/types/daggerheart'
import type { Session } from '~/server/utils/db'
import type { CombatAttackRecord, CombatProfile } from '~/types/combat'
import type { EncounterAction, EncounterActionRecord, EncounterActionSource, FeatureEvent } from '~/types/encounterActions'
import { actsWhileDown, describeTrigger } from '~/utils/encounterActions'
import { eventBeforeAttack, eventsFromAttack, eventsFromChange, findOffers, type FeatureOffer, type FeatureReactor } from '~/utils/featureOffers'

const route = useRoute()
const api = useApi()
const sessionId = Number(route.params.id)

const { data: session } = await useAsyncData(`session-${sessionId}`, () =>
  api.get<Session>(`/api/sessions/${sessionId}`)
)

const slideOver = useSlideOver()
const runEyebrow = computed(() => [session.value?.sessionNumber ? `Session ${session.value.sessionNumber}` : 'Session', 'Live'].join(' · '))
const activeTab = ref<'scene' | 'combat' | 'tools'>('scene')
const restDialogOpen = ref(false)
const runError = ref('')
const art = useArtReveal(sessionId, (message) => { runError.value = message }, sharedReveal())
provide('artReveal', art)
const combatStarting = ref(false)
const timelineExpanded = ref(true)
const combatProfiles = ref<CombatProfile[]>([])
const attackPair = ref<{ attackerId: number; targetId: number } | null>(null)
const inspectedAttack = ref<CombatAttackRecord | null>(null)
const damageTargetId = ref<number | null>(null)
const selectedAction = ref<{ source: EncounterActionSource; sourceName: string; action: EncounterAction; targetId?: number; reason?: string } | null>(null)
const inspectedAction = ref<EncounterActionRecord | null>(null)
let profileLoadId = 0

const { events, addEvent, refresh: refreshTimeline } = useTimeline(sessionId, { notify: true })
const { state: combatState, combatants, startCombat, endCombat, addCombatant, addPrepared, updateCombatant, removeCombatant, refresh: refreshCombat, ensureState, updateTokens, setPosition, tokenImages } = useCombat(sessionId)
const { activeSceneSlug, sceneData, linkedEntities, activateScene, deactivateScene, refresh: refreshScene } = useActiveScene(sessionId)
const attackAttacker = computed(() => combatants.value.find(c => c.id === attackPair.value?.attackerId))
const attackTarget = computed(() => combatants.value.find(c => c.id === attackPair.value?.targetId))
const damageTarget = computed(() => combatants.value.find(c => c.id === damageTargetId.value))
const outcomeTarget = computed(() => damageTarget.value ?? (
  !inspectedAttack.value && attackAttacker.value?.isPlayer && !attackTarget.value?.isPlayer
    ? attackTarget.value : undefined
))

const selectedCombatantId = ref<number | null>(null)
const combatImage = ref<string | null>(null)
const combatView = ref<'map' | 'list'>('list')
onMounted(() => { try { if (localStorage.getItem('combatView') === 'map') combatView.value = 'map' } catch { /* storage unavailable */ } })
function setCombatView(view: 'map' | 'list') {
  combatView.value = view
  try { localStorage.setItem('combatView', view) } catch { /* storage unavailable */ }
}
async function moveToken(id: number, x: number | null, y: number | null) {
  runError.value = ''
  try { await setPosition(id, x, y) }
  catch (cause) { runError.value = cause instanceof Error ? cause.message : 'Could not move the token.' }
}
// The map is the active scene's combat image (same lookup the table state uses).
let combatImageLoadId = 0
watch([activeSceneSlug, activeTab, () => !!combatState.value?.active], async () => {
  const slug = activeSceneSlug.value
  const id = ++combatImageLoadId
  if (!slug) { combatImage.value = null; return }
  if (activeTab.value !== 'combat') return
  try {
    const { filename } = await api.get<{ filename: string | null }>(`/api/table/images?ownerType=scene_combat&ownerRef=${encodeURIComponent(slug)}`)
    if (id === combatImageLoadId) combatImage.value = filename ? `/api/table/images/${filename}` : null
  } catch { if (id === combatImageLoadId) combatImage.value = null }
}, { immediate: true })

function combatantLabel(id: number): string {
  const c = combatants.value.find(item => item.id === id)
  if (!c) return ''
  const matching = combatants.value.filter(item => item.name === c.name)
  return matching.length > 1 ? `${c.name} ${matching.findIndex(item => item.id === id) + 1}` : c.name
}
async function refreshCombatProfiles() {
  const id = ++profileLoadId
  const profiles = await api.get<CombatProfile[]>(`/api/combat/profiles?sessionId=${sessionId}`)
  if (id === profileLoadId) combatProfiles.value = profiles
}
async function loadCombatProfiles() {
  try { await refreshCombatProfiles() }
  catch (cause) { runError.value = cause instanceof Error ? cause.message : 'Could not load combat attacks and features.' }
}
watch(() => combatants.value.map(c => c.id).join(','), loadCombatProfiles)

async function handleAttack(pair: { attackerId: number; targetId: number }) {
  runError.value = ''
  try {
    await refreshCombatProfiles()
    closeAttack()
    closeAction()
    beforeAttack(pair.attackerId, pair.targetId, () => { attackPair.value = pair })
  } catch (cause) {
    runError.value = cause instanceof Error ? cause.message : 'Could not open this attack.'
  }
}
async function handleInspectAttack(id: number) {
  runError.value = ''
  try {
    inspectedAttack.value = await api.get<CombatAttackRecord>(`/api/combat/attacks/${id}?sessionId=${sessionId}`)
    attackPair.value = null
    damageTargetId.value = null
    closeAction()
  } catch (cause) {
    runError.value = cause instanceof Error ? cause.message : 'Could not open the recorded attack.'
  }
}
// Features whose `when` matches what just happened are offered one dialog at a time, once the current dialog has closed.
const reminderToasts = useTimelineToasts()
const reactionQueue = ref<FeatureOffer[]>([])
const offeredRecords = new Set<string>()
// an adversary attack waiting for its "before attacking" features; a stop step drops it
let pendingAttack: (() => void) | null = null
function reactors(): FeatureReactor[] {
  return [
    ...combatants.value.filter(c => !c.isPlayer && c.currentHp > 0).map(c => {
      const profile = combatProfiles.value.find(p => p.combatantId === c.id)
      return { source: { kind: 'adversary', combatantId: c.id } as EncounterActionSource, combatantId: c.id, name: combatantLabel(c.id), statBlock: profile?.statBlock ?? null, usage: profile?.usage }
    }),
    ...combatEnvironments.value.map(r => ({ source: { kind: 'environment', referenceId: r.id } as EncounterActionSource, combatantId: null, name: r.label, statBlock: r.statBlock ?? null })),
  ]
}
function beforeAttack(attackerId: number, targetId: number | null, attack: () => void) {
  const attacker = combatants.value.find(c => c.id === attackerId)
  const target = combatants.value.find(c => c.id === targetId) ?? undefined
  const offers = attacker ? findOffers([eventBeforeAttack(attacker, target)], reactors()) : []
  if (!offers.length) return attack()
  pendingAttack = attack
  reactionQueue.value.push(...offers)
}
function queueOffers(record?: CombatAttackRecord | EncounterActionRecord) {
  if (!record || record.status !== 'applied' || record.pcSyncPending) return
  const key = `${'attacker' in record ? 'attack' : 'action'}-${record.id}`
  if (offeredRecords.has(key)) return
  offeredRecords.add(key)
  const events = 'attacker' in record ? eventsFromAttack(record) : record.events ?? []
  const ran = 'source' in record ? `${JSON.stringify(record.source)}-${record.action.id}` : ''
  queueEventOffers(events, ran)
}
// `ran` is the feature that caused the events; it is not offered back to itself
function queueEventOffers(events: FeatureEvent[], ran = '') {
  if (!events.length) return
  for (const e of events) {
    if (e.name === 'defeated' && e.targetId !== null && !downQueue.value.includes(e.targetId)) downQueue.value.push(e.targetId)
  }
  reactionQueue.value.push(...findOffers(events, reactors()).filter(o => `${JSON.stringify(o.source)}-${o.action.id}` !== ran))
}
// combatants that just dropped to 0 HP; their popup waits for other dialogs and queued reactions
const downQueue = ref<number[]>([])
const downPending = ref(false)
const downCombatant = computed(() => {
  if (dialogOpen.value || reactionQueue.value.length || !downQueue.value.length) return null
  return combatants.value.find(c => c.id === downQueue.value[0]) ?? null
})
// a queued id whose combatant is gone (removed) would block the queue
watch(downQueue, queue => { if (queue.length && !combatants.value.some(c => c.id === queue[0])) queue.shift() }, { deep: true })
function closeDown() {
  downQueue.value.shift()
}
async function saveDownFlavor(flavor: string) {
  const c = downCombatant.value
  if (!c || !flavor) return closeDown()
  downPending.value = true
  runError.value = ''
  try {
    await refreshTimeline()
    // attacks and features already logged "X is down": add the flavor to that entry, else log it now (HP − on the card)
    const logged = events.value.filter(e => !e.deleted && e.eventType === 'combatant_down' && e.content.startsWith(c.name)).at(-1)
    if (logged) {
      await api.put(`/api/sessions/${sessionId}/timeline/${logged.id}`, { content: `${logged.content} — ${flavor}` })
      await refreshTimeline()
    } else {
      await addEvent({ eventType: 'combatant_down', content: `${c.name} is down — ${flavor}`, entityRef: c.pcSlug ?? undefined })
    }
    closeDown()
  } catch (err) {
    runError.value = err instanceof Error ? err.message : 'Could not add the flavor to the timeline'
  } finally {
    downPending.value = false
  }
}
const dialogOpen = computed(() => !!(selectedAction.value || inspectedAction.value || attackPair.value || inspectedAttack.value || damageTargetId.value))
watch([dialogOpen, () => reactionQueue.value.length], ([open, queued]) => {
  if (open) return
  if (!queued) {
    // every before-attack feature is done (applied or cancelled): the attack goes ahead unless one stopped it
    const attack = pendingAttack
    pendingAttack = null
    attack?.()
    return
  }
  const next = reactionQueue.value.shift()!
  // a feature reacting to its own creature's defeat still runs once it is down
  const alive = next.source.kind === 'environment' || actsWhileDown(next.action) || combatants.value.some(c => next.source.kind === 'adversary' && c.id === next.source.combatantId && c.currentHp > 0)
  if (!alive) return
  closeAttack()
  inspectedAction.value = null
  const targetId = next.event.targetId !== null && next.event.targetId !== (next.source.kind === 'adversary' ? next.source.combatantId : null) ? next.event.targetId : undefined
  selectedAction.value = { source: next.source, sourceName: next.sourceName, action: next.action, targetId, reason: describeTrigger(next.trigger) }
})

async function handleAttackApplied(record?: CombatAttackRecord | EncounterActionRecord) {
  if (record && 'stopped' in record && record.stopped) {
    pendingAttack = null
    reactionQueue.value = reactionQueue.value.filter(o => o.event.name !== 'attack.declared')
  }
  if (record && 'reminders' in record && record.status === 'applied') {
    record.reminders?.forEach((text, i) => reminderToasts.remind(`reminder:${record.id}:${i}`, text, `${record.sourceName} · ${record.action.name}`))
  }
  queueOffers(record)
  void refreshCombatProfiles().catch(() => { /* usage refreshes on the next load */ })
  try {
    await Promise.all([refreshCombat(), refreshTimeline(), refreshParty(), refreshAssist()])
  } catch (cause) {
    runError.value = cause instanceof Error ? cause.message : 'Attack recorded, but the display could not be refreshed.'
  }
}
function closeAttack() {
  attackPair.value = null
  inspectedAttack.value = null
  damageTargetId.value = null
}

function handleUseAction(source: EncounterActionSource, sourceName: string, action: EncounterAction, targetId?: number) {
  closeAttack()
  inspectedAction.value = null
  const open = () => { selectedAction.value = { source, sourceName, action, targetId } }
  if (action.type === 'attack' && source.kind === 'adversary') beforeAttack(source.combatantId, targetId ?? null, open)
  else open()
}
function handleCombatantAction(combatantId: number, action: EncounterAction, targetId?: number) {
  handleUseAction({ kind: 'adversary', combatantId }, combatantLabel(combatantId), action, targetId)
}
function handleEnvironmentAction(reference: SessionReference, action: EncounterAction) {
  handleUseAction({ kind: 'environment', referenceId: reference.id }, reference.label, action)
}
async function handleInspectAction(id: number) {
  runError.value = ''
  try {
    const record = await api.get<EncounterActionRecord>(`/api/combat/actions/${id}?sessionId=${sessionId}`)
    closeAttack()
    selectedAction.value = null
    inspectedAction.value = record
  } catch (cause) {
    runError.value = cause instanceof Error ? cause.message : 'Could not open the recorded action.'
  }
}
function closeAction() {
  selectedAction.value = null
  inspectedAction.value = null
}

const beatsSlug = computed(() => activeSceneSlug.value ?? '')
const { beats, beatOutcomes, sceneOutcomes, beatUsage, markUsed, unmarkUsed, refresh: refreshBeats } = useBeats(beatsSlug, sessionId)

const { blocks: flowBlocks, refresh: refreshFlow } = useSessionFlow(sessionId)

const { pcs: partyPcs, refresh: refreshParty } = usePartyRoster()
const { images: pcTokens } = useTokenImages('pc_token')
const { state: assistState, refresh: refreshAssist, act: assistAction } = useDaggerheartAssist(sessionId)
const preparedAdversaries = computed(() => {
  const distinct = new Map<string, SessionReference>()
  for (const reference of assistState.value.references) {
    if (reference.referenceType !== 'adversary') continue
    const key = reference.sourceEntitySlug ? `library:${reference.sourceType ?? 'adversary'}:${reference.sourceEntitySlug}` : `reference:${reference.id}`
    const previous = distinct.get(key)
    if (!previous || reference.id > previous.id) distinct.set(key, reference)
  }
  return [...distinct.values()]
})
const combatEnvironments = computed(() => assistState.value.references.filter(reference =>
  reference.referenceType === 'environment'
  && (!combatState.value?.environmentReferenceIds || combatState.value.environmentReferenceIds.includes(reference.id)),
))

function pcImageUrl(pc: { data: Record<string, unknown>; slug: string }): string | null {
  if (!pc.data.image) return null
  return `/api/vault/pc/${pc.slug}/image/${pc.data.image}`
}

const combatSyncTrigger = useState('combatSyncTrigger', () => 0)
watch(combatSyncTrigger, async () => {
  try {
    await Promise.all([refreshCombat(), refreshParty(), refreshTimeline()])
  } catch (cause) {
    runError.value = cause instanceof Error ? cause.message : 'Could not refresh the character and timeline.'
  }
})

import type { VaultScene } from '~/types/entities'

interface RecentEntity {
  slug: string
  type: string
  name: string
}

const flowSceneDataMap = ref<Record<string, VaultScene>>({})
const encounterSceneSlugs = computed(() => flowBlocks.value.flatMap(block => block.sceneSlug ? [block.sceneSlug] : []))
const encounterSceneNames = computed(() => Object.fromEntries(
  Object.entries(flowSceneDataMap.value).map(([slug, scene]) => [slug, String(scene.data.name ?? slug)]),
))
const recentEntities = ref<RecentEntity[]>([])

async function handleRosterChanged() {
  try {
    await refreshAssist()
  } catch (cause) {
    runError.value = cause instanceof Error ? cause.message : 'Could not reload the encounter roster.'
  }
}

async function handleAddPrepared(reference: SessionReference) {
  runError.value = ''
  try {
    await addPrepared(reference.id)
  } catch (cause) {
    runError.value = cause instanceof Error ? cause.message : 'Could not add the prepared adversary to combat.'
  }
}

async function handleAddLibrary({ slug, source, count }: { slug: string; source: 'adversary' | 'npc'; count: number }) {
  runError.value = ''
  try {
    const { references } = await assistAction<{ references: SessionReference[] }>('reference-pull', { entityType: 'adversary', entitySlug: slug, source, count })
    for (const reference of references) await addPrepared(reference.id)
  } catch (cause) {
    runError.value = cause instanceof Error ? cause.message : 'Could not add the adversary to combat.'
  }
}

const completedScenes = computed(() => new Set(
  events.value
    .filter(event => !event.deleted && event.eventType === 'scene_closed' && event.sceneSlug)
    .map(event => event.sceneSlug!),
))
const sceneOutcomesMap = computed(() => Object.fromEntries(
  events.value
    .filter(event => !event.deleted && event.eventType === 'scene_closed' && event.sceneSlug)
    .map(event => [
      event.sceneSlug!,
      typeof event.metadata?.outcome === 'string'
        ? event.metadata.outcome
        : event.content.includes(' -- ')
          ? event.content.split(' -- ').slice(1).join(' -- ')
          : '',
    ]),
))

const sessionClock = ref('00:00')
let clockStart: number | null = null
let clockInterval: ReturnType<typeof setInterval> | null = null
let timelineRefreshInterval: ReturnType<typeof setInterval> | null = null
let timelineRefreshing = false

// Not behind the timeline's in-flight guard, so a slow refresh can't leave the chip stale.
const refreshArtOnVisible = () => { if (document.visibilityState !== 'hidden') art.refresh() }

async function refreshLiveTimeline(e?: Event) {
  if (timelineRefreshing || document.visibilityState === 'hidden') return
  timelineRefreshing = true
  try {
    // Coming back to the tab also reloads combat, so a crop edited in another tab shows up.
    await Promise.all([refreshTimeline(), refreshBeats(), ...(e?.type === 'visibilitychange' ? [refreshCombat()] : [])])
  } catch (cause) {
    runError.value = cause instanceof Error ? cause.message : 'Could not refresh live-session updates.'
  } finally {
    timelineRefreshing = false
  }
}

function startClock() {
  const startedAt = session.value?.runStartedAt
  if (!startedAt) return
  const normalized = startedAt.includes('T') ? startedAt : `${startedAt.replace(' ', 'T')}Z`
  clockStart = new Date(normalized).getTime()
  if (!Number.isFinite(clockStart)) return
  updateClock()
  clockInterval = setInterval(() => {
    updateClock()
  }, 1000)
}

function updateClock() {
  if (!clockStart) return
  const elapsed = Math.max(0, Math.floor((Date.now() - clockStart) / 1000))
  const h = String(Math.floor(elapsed / 3600)).padStart(2, '0')
  const m = String(Math.floor((elapsed % 3600) / 60)).padStart(2, '0')
  sessionClock.value = `${h}:${m}`
}

onMounted(async () => {
  await ensureState(sessionId)
  await Promise.all([
    art.refresh(),
    refreshTimeline(),
    refreshCombat(),
    refreshScene(),
    refreshFlow(),
    refreshParty(),
    refreshAssist(),
    loadCombatProfiles(),
  ])
  if (activeSceneSlug.value) {
    await refreshBeats()
  }
  await loadFlowSceneData()
  startClock()
  timelineRefreshInterval = setInterval(refreshLiveTimeline, 5000)
  document.addEventListener('visibilitychange', refreshLiveTimeline)
  document.addEventListener('visibilitychange', refreshArtOnVisible)
})

onUnmounted(() => {
  if (clockInterval) clearInterval(clockInterval)
  if (timelineRefreshInterval) clearInterval(timelineRefreshInterval)
  document.removeEventListener('visibilitychange', refreshLiveTimeline)
  document.removeEventListener('visibilitychange', refreshArtOnVisible)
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
  const name = sceneData.value ? String(sceneData.value.data.name ?? sceneData.value.slug) : ''
  await deactivateScene(outcome, name)
  await Promise.all([refreshTimeline(), refreshAssist()])
}

async function handleCancelScene() {
  await api.post(`/api/sessions/${sessionId}/cancel-scene`, {})
  activeSceneSlug.value = null
  await Promise.all([refreshTimeline(), refreshAssist()])
}

async function handleBeatUsed(beatId: number, outcomeId?: number, customOutcome?: string) {
  runError.value = ''
  try {
    await markUsed(beatId, { outcomeId, customOutcome })
    await refreshTimeline()
  } catch (cause) {
    runError.value = cause instanceof Error ? cause.message : 'Could not record this beat.'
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

function selectTab(tab: 'scene' | 'combat' | 'tools') {
  if (tab !== activeTab.value) timelineExpanded.value = tab !== 'combat'
  activeTab.value = tab
}

function addPc() {
  navigateTo(`/world/pc/new?returnTo=${encodeURIComponent(route.fullPath)}`)
}

async function handleStartCombat() {
  await startCombat()
  await refreshTimeline()
  selectTab('combat')
}

async function handleStartSceneCombat(sceneSlug: string) {
  if (combatStarting.value) return
  combatStarting.value = true
  runError.value = ''
  try {
    await refreshCombat()
    const endActiveCombat = !!combatState.value?.active
    if (endActiveCombat && !confirm('End the current combat and start this scene encounter?')) return
    await startCombat({ sceneSlug, endActiveCombat })
    selectTab('combat')
    await Promise.all([refreshTimeline(), refreshAssist()])
  } catch (cause) {
    runError.value = cause instanceof Error ? cause.message : 'Could not start the scene encounter.'
  } finally {
    combatStarting.value = false
  }
}

async function handleEndCombat() {
  await endCombat()
  await refreshCombat()
  await refreshTimeline()
  selectTab('scene')
}

async function handleUpdateCombatant(id: number, updates: Partial<{ currentHp: number; currentStress: number; armorSlotsUsed: number; conditions: string; currentHope: number }>) {
  const before = combatants.value.find(c => c.id === id)
  const snapshot = before ? { ...before } : undefined
  await updateCombatant(id, updates)
  // hand changes on the card (HP −, Stress +, conditions) fire the same triggers as attacks
  const after = combatants.value.find(c => c.id === id)
  if (snapshot && after) queueEventOffers(eventsFromChange(snapshot, after))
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
    await Promise.all([refreshTimeline(), refreshCombat(), refreshAssist(), refreshParty()])
  } catch (err) {
    runError.value = err instanceof Error ? err.message : 'Live-session action failed'
  }
}

async function handleRest(payload: Record<string, unknown>) {
  await handleAssistAction('rest', payload)
  if (!runError.value) restDialogOpen.value = false
}

async function handleResolveFollowUp(followUpId: number) {
  await handleAssistAction('follow-up-status', { followUpId, status: 'resolved' })
}

function handleDamage(combatantId: number) {
  closeAttack()
  closeAction()
  damageTargetId.value = combatantId
}

async function handleDeathMove(combatantId: number, move: DeathMoveType, outcome: string, scar: string, retired: boolean) {
  await handleAssistAction('death-move', { combatantId, move, outcome, scar, retired })
}

async function handleFearChange(val: number) {
  await updateTokens({ fear: val })
  await Promise.all([refreshCombat(), refreshTimeline()])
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
        <span class="topbar-eyebrow ui-label ui-label-accent">{{ runEyebrow }}</span>
        <h1 class="topbar-h1">{{ session?.title || session?.vaultSessionSlug || 'Untitled session' }}</h1>
        <div class="topbar-tools">
          <span aria-live="polite"><button v-if="art.reveal.value" type="button" class="art-chip ui-text-btn" @click="art.hide()"><Eye :size="12" /> Showing: {{ art.reveal.value.label }} &middot; Hide</button></span>
          <a :href="`/table/${sessionId}`" :target="`table-${sessionId}`" class="table-link ui-text-btn" title="Open the table view in its own tab, reusing it if already open"><Monitor :size="12" /> Table view</a>
        </div>
      </div>
    </Teleport>

    <div v-if="runError" class="run-error" role="alert">
      {{ runError }}
      <button type="button" class="ui-text-btn danger" @click="runError = ''">Dismiss</button>
    </div>

    <div v-if="activeTab !== 'combat'" class="party-strip" :class="{ 'party-strip-empty': !partyPcs.length }">
      <span v-if="!partyPcs.length" class="party-empty-copy ui-muted">No player characters in this campaign yet.</span>
      <button
        v-for="pc in partyPcs"
        :key="pc.slug"
        type="button"
        class="pc-slot ui-art-row mini"
        @click="slideOver.open('pc', pc.slug)"
      >
        <ArtStrip :image="pcTokens[pc.slug] ?? (pcImageUrl(pc) ? { url: pcImageUrl(pc)! } : null)"  entity-type="pc" />
        <span class="pc-info ui-art-text">
          <span class="pc-info-name ui-art-name">{{ pc.data.name ?? pc.slug }}</span>
          <span v-if="pc.data.class" class="pc-info-class ui-art-aside">
            {{ pc.data.class }}<template v-if="pc.data.subclass"> ({{ pc.data.subclass }})</template><template v-if="pc.data.max_hp"> &middot; {{ pc.data.current_hp ?? pc.data.max_hp }}/{{ pc.data.max_hp }} HP</template>
          </span>
          <span v-if="pcExperiences(pc).length" class="pc-daggerheart-line">{{ pcExperiences(pc).join(' · ') }}</span>
        </span>
      </button>
      <button type="button" class="add-pc-btn ui-text-btn" @click="addPc"><Plus :size="14" /> {{ partyPcs.length ? 'PC' : 'Add first PC' }}</button>
    </div>

    <div class="fear-bar">
      <FearTracker
        :fear="combatState?.fear ?? 0"
        @update-fear="handleFearChange"
      />
    </div>

    <div class="run-layout" :class="{ 'timeline-collapsed': !timelineExpanded }">
      <!-- Left column: Scene / Combat -->
      <div class="run-main">
        <div class="tab-bar">
          <button class="tab-btn" :class="{ active: activeTab === 'scene' }" @click="selectTab('scene')">
            <Clapperboard :size="14" /> Scene
          </button>
          <button class="tab-btn" :class="{ active: activeTab === 'combat' }" @click="selectTab('combat')">
            <Swords :size="14" /> Combat
          </button>
          <button class="tab-btn" :class="{ active: activeTab === 'tools' }" @click="selectTab('tools')">
            <Wrench :size="13" /> Trackers
          </button>
          <div class="session-clock">
            <Clock :size="12" />
            <span>{{ sessionClock }}</span>
          </div>
        </div>

        <div v-if="activeTab === 'scene'" class="tab-content">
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
          >
            <SceneGallery :slug="activeSceneSlug" mode="run" class="run-gallery" />
            <SceneEncounterPanel
              :scene-slug="activeSceneSlug"
              :scene-data="sceneData.data"
              :session-id="sessionId"
              :combat-starting="combatStarting"
              @start-combat="handleStartSceneCombat"
            />
          </RunSceneView>
          <RunScenelessView
            v-else
            :flow-blocks="flowBlocks"
            :scene-data-map="flowSceneDataMap"
            :completed-scenes="completedScenes"
            :scene-outcomes-map="sceneOutcomesMap"
            :recent-entities="recentEntities"
            @activate-scene="handleActivateScene"
            @entity-action="handleEntityAction"
            @open-scene="(slug: string) => slideOver.open('scene', slug)"
          />
        </div>

        <div v-else-if="activeTab === 'combat'" class="tab-content">
          <div v-if="combatEnvironments.length" class="combat-environments">
            <h3>Encounter environments</h3>
            <EncounterReferenceList :references="combatEnvironments" :combat-active="!!combatState?.active" :fear="combatState?.fear ?? 0" @use-action="handleEnvironmentAction" />
          </div>
          <div v-if="combatState?.active" class="combat-view-toggle">
            <button type="button" class="tab-btn" :class="{ active: combatView === 'list' }" @click="setCombatView('list')"><List :size="14" /> List</button>
            <button v-if="combatImage" type="button" class="tab-btn" :class="{ active: combatView === 'map' }" @click="setCombatView('map')"><MapIcon :size="14" /> Map</button>
            <NuxtLink v-else-if="activeSceneSlug" :to="`/world/scene/${activeSceneSlug}`" class="map-hint">Add a combat image on the scene</NuxtLink>
            <span v-else class="map-hint muted">Activate a scene with a combat image to use the map</span>
          </div>
          <RunCombatTracker
            v-model:selected-id="selectedCombatantId"
            :state="combatState"
            :combatants="combatants"
            :prepared-adversaries="preparedAdversaries"
            :profiles="combatProfiles"
            :token-images="tokenImages"
            @start-combat="handleStartCombat"
            @end-combat="handleEndCombat"
            @add-combatant="addCombatant"
            @add-pc="addPc"
            @add-prepared="handleAddPrepared"
            @add-library="handleAddLibrary"
            @update-combatant="handleUpdateCombatant"
            @remove-combatant="removeCombatant"
            @damage="handleDamage"
            @death-move="handleDeathMove"
            @attack="handleAttack"
            @use-action="handleCombatantAction"
            @open-pc="slug => slideOver.open('pc', slug)"
          >
            <template v-if="combatState?.active && combatImage && combatView === 'map'" #map>
              <CombatMap
                :image="combatImage"
                :combatants="combatants"
                :selected-id="selectedCombatantId"
                :token-images="tokenImages"
                @select="id => selectedCombatantId = id"
                @attack="handleAttack"
                @move="(id: number, x: number, y: number) => moveToken(id, x, y)"
                @unplace="(id: number) => moveToken(id, null, null)"
              />
            </template>
          </RunCombatTracker>
        </div>
        <div v-else class="tab-content tools-content">
          <div class="run-encounter-roster">
            <PrepEncounterPanel :session-id="sessionId" :scene-slugs="encounterSceneSlugs" :scene-names="encounterSceneNames" @changed="handleRosterChanged" />
          </div>
          <RunAssistPanel
            :state="assistState"
            @action="handleAssistAction"
          />
        </div>
      </div>

      <!-- Right column: Timeline -->
      <div class="run-panel">
        <div class="timeline-region">
          <RunTimeline
            :events="events"
            :follow-ups="assistState.followUps"
            :collapsed="!timelineExpanded"
            @add-note="handleStructuredNote"
            @delete-event="handleDeleteEvent"
            @resolve-follow-up="handleResolveFollowUp"
            @inspect-attack="handleInspectAttack"
            @inspect-action="handleInspectAction"
            @toggle="timelineExpanded = !timelineExpanded"
          />
        </div>
        <CombatantDownDialog
          v-if="downCombatant"
          :key="downCombatant.id" :name="downCombatant.name" :is-player="downCombatant.isPlayer" :pending="downPending"
          @save="saveDownFlavor" @close="closeDown"
        />
        <QuickAttackOutcomeDialog
          v-if="outcomeTarget"
          :key="damageTarget ? `damage-${damageTarget.id}` : `outcome-${attackPair?.attackerId}-${attackPair?.targetId}`"
          :session-id="sessionId"
          :attacker="damageTarget ? undefined : attackAttacker"
          :target="outcomeTarget"
          @close="closeAttack"
          @applied="handleAttackApplied"
          @events="queueEventOffers"
        />
        <CombatAttackDialog
          v-if="inspectedAttack || (attackPair && attackAttacker && attackTarget && !attackAttacker.isPlayer)"
          :key="inspectedAttack ? `record-${inspectedAttack.id}` : `${attackPair?.attackerId}-${attackPair?.targetId}`"
          :session-id="sessionId"
          :attacker="attackAttacker"
          :target="attackTarget"
          :attacker-label="attackAttacker ? combatantLabel(attackAttacker.id) : undefined"
          :target-label="attackTarget ? combatantLabel(attackTarget.id) : undefined"
          :attacker-profile="combatProfiles.find(p => p.combatantId === attackAttacker?.id)"
          :target-profile="combatProfiles.find(p => p.combatantId === attackTarget?.id)"
          :record="inspectedAttack ?? undefined"
          :fear="combatState?.fear ?? 0"
          @use-action="action => attackAttacker && handleCombatantAction(attackAttacker.id, action, attackTarget?.id)"
          @close="closeAttack"
          @applied="handleAttackApplied"
        />
        <EncounterActionDialog
          v-if="selectedAction || inspectedAction"
          :key="inspectedAction ? `action-record-${inspectedAction.id}` : `${selectedAction?.sourceName}-${selectedAction?.action.id}`"
          :session-id="sessionId" :fear="combatState?.fear ?? 0" :combatants="combatants"
          :source="selectedAction?.source" :source-name="selectedAction?.sourceName"
          :action="selectedAction?.action" :initial-target-id="selectedAction?.targetId" :reason="selectedAction?.reason"
          :record="inspectedAction ?? undefined" :token-images="tokenImages"
          @close="closeAction" @applied="handleAttackApplied"
        />
        <RunStatusStrip
          :state="assistState"
          @manage="selectTab('tools')"
          @rest="restDialogOpen = true"
        />
      </div>
    </div>
    <RunRestDialog
      :visible="restDialogOpen"
      :combatants="combatants"
      :countdowns="assistState.countdowns"
      @close="restDialogOpen = false"
      @record="handleRest"
    />
  </div>
</template>

<style scoped>
.art-chip { font-size: 12px; color: var(--accent); }
.run-encounter-roster { padding: 16px 24px 0; }
.combat-environments { margin-bottom: 16px; }
.combat-environments h3 { font-family: var(--font-display); color: var(--entity-environment); font-weight: 400; font-size: 17px; }
.run-page { padding: 0; height: 100%; display: flex; flex-direction: column; }
.run-error {
  display: flex; justify-content: space-between; align-items: center;
  padding: 8px 20px; color: var(--red);
  border-bottom: 1px solid rgba(200, 80, 96, .25); font-size: 13px;
}
.run-error .ui-text-btn { color: var(--red); }

.topbar-left { position: absolute; left: 20px; top: 50%; transform: translateY(-50%); }
.topbar-center { display: flex; flex-direction: column; align-items: center; gap: 2px; flex: 1; }
.topbar-tools { display: flex; align-items: center; justify-content: center; gap: 16px; flex-wrap: wrap; }
.topbar-eyebrow { font-size: 11px; letter-spacing: 2px; }
.topbar-h1 { font-family: var(--font-display); font-size: 26px; font-weight: 400; color: var(--text-primary); margin: 0; line-height: 1.15; }
.session-clock {
  display: flex;
  align-items: center;
  gap: 5px;
  color: var(--text-secondary);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  margin-left: auto;
}

.fear-bar {
  padding: 4px 20px;
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
}

.run-layout { display: flex; gap: 0; flex: 1; min-height: 0; }
.run-layout.timeline-collapsed { flex-direction: column; }
.timeline-collapsed .run-panel { width: 100%; flex: 0 0 auto; border-top: 1px solid var(--border); }
.timeline-collapsed .timeline-region { flex: none; }

.run-main {
  flex: 1;
  min-height: 0;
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
  font-size: 14px;
  padding: 12px 16px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  transition: color var(--transition-fast), border-color var(--transition-fast);
}
.combat-view-toggle { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
.map-hint { font-size: 12px; color: var(--accent); }
.map-hint.muted { color: var(--text-muted); }
.tab-btn:hover { color: var(--text-secondary); }
.tab-btn.active { color: var(--accent); border-bottom-color: var(--accent); }

.tab-content {
  flex: 1;
  overflow-y: auto;
  padding: 20px 24px;
}
.tools-content { padding: 0; }

.run-panel {
  width: 360px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  min-height: 0;
}
.timeline-region { flex: 1; min-height: 0; overflow: hidden; }

.party-strip {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 8px 20px;
  flex-shrink: 0;
}
.party-strip-empty { min-height: 48px; }
.add-pc-btn { flex-shrink: 0; margin-left: 10px; color: var(--accent); }

/* party bar: faded art rows from .ui-art-row.mini (assets/css/ui.css), side by side */
.pc-slot { width: auto; flex: 0 1 270px; min-width: 0; }
.pc-slot::after { display: none; }
.pc-daggerheart-line {
  color: var(--text-muted);
  font-size: 11px;
  max-width: 240px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.run-gallery { margin-bottom: 16px; }
@media (max-width: 1250px) {
  .run-panel { width: 340px; }
  .party-strip { overflow-x: auto; }
  .pc-slot { flex-shrink: 0; }
  .tab-content { padding-inline: 18px; }
}
@media (max-width: 1100px) {
  .run-layout { flex-direction: column; }
  .run-panel { width: 100%; flex: 0 0 270px; max-height: 270px; border-top: 1px solid var(--border); }
  .timeline-collapsed .run-panel { flex: 0 0 auto; max-height: none; }
}
</style>
