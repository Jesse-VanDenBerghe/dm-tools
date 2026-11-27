<script setup lang="ts">
import { MessageSquare, Loader2, CheckCircle } from '@lucide/vue'
import type { TimelineEventEntity } from '~/server/utils/db'
import { formatNarrativeTimeline } from '~/utils/narrativeTimeline'

const props = defineProps<{ sessionId: number; completedSteps: readonly string[] }>()

const api = useApi()
const router = useRouter()
const { toggle, createConversation, sendMessage, state: aiState, onDataChanged } = useAiChat()
const { events, eventEntities, refresh: refreshTimeline } = useRecapTimeline(props.sessionId)
const { playerRecap, stateSnapshot, load: loadSummary } = useRecapSummary(props.sessionId)
const { threads, developments, refresh: refreshThreads } = useThreads()
const { state: assistState, refresh: refreshAssist, setFollowUpStatus } = useDaggerheartAssist(props.sessionId)

onMounted(async () => {
  await Promise.all([refreshTimeline(), loadSummary(), refreshThreads(), refreshAssist()])
  await refreshProposals()
})

// --- Entity reference list ---

interface EntityRef {
  entityType: string
  entitySlug: string
  count: number
}

interface EntityGroup {
  type: string
  entities: EntityRef[]
}

const entityRefs = computed<EntityRef[]>(() => {
  const map = new Map<string, EntityRef>()
  for (const entities of Object.values(eventEntities.value)) {
    for (const e of entities as TimelineEventEntity[]) {
      const key = `${e.entityType}::${e.entitySlug}`
      const existing = map.get(key)
      if (existing) {
        existing.count++
      } else {
        map.set(key, { entityType: e.entityType, entitySlug: e.entitySlug, count: 1 })
      }
    }
  }
  return Array.from(map.values()).sort((a, b) => a.entityType.localeCompare(b.entityType) || a.entitySlug.localeCompare(b.entitySlug))
})

const worldFollowUps = computed(() => assistState.value.followUps.filter(item => item.status === 'world'))

const entityGroups = computed<EntityGroup[]>(() => {
  const groups = new Map<string, EntityRef[]>()
  for (const ent of entityRefs.value) {
    const list = groups.get(ent.entityType) ?? []
    list.push(ent)
    groups.set(ent.entityType, list)
  }
  return Array.from(groups.entries()).map(([type, entities]) => ({ type, entities }))
})

function getEntityColor(type: string) {
  return useEntityColor(type).value
}

// --- Proposals ---

interface AiProposal {
  id: number
  entityType: string
  slug: string
  changes: string
  reasoning: string
  status: string
}

const proposals = ref<AiProposal[]>([])

async function refreshProposals() {
  try {
    proposals.value = await api.get<AiProposal[]>('/api/ai/proposals?status=pending')
  } catch {
    proposals.value = []
  }
}

onDataChanged(() => refreshProposals())

// --- Launch Quill ---

const isLaunchingQuill = ref(false)

async function launchQuill() {
  isLaunchingQuill.value = true
  try {
    const label = `Session ${props.sessionId} World Updates`
    await createConversation(label)

    // story only: HP, Fear and roll lines would end up in the world updates
    const timelineText = formatNarrativeTimeline(events.value, eventEntities.value as Record<number, TimelineEventEntity[]>)

    const contextMessage = [
      `Context for Session ${props.sessionId} world update review:`,
      '',
      '## Session Timeline',
      timelineText,
      '',
      '## Player Recap',
      playerRecap.value || '(not written)',
      '',
      '## State Snapshot',
      stateSnapshot.value || '(not written)',
      '',
      '## Flagged World Updates',
      worldFollowUps.value.map(item => `- ${item.content}`).join('\n') || '(none flagged)',
      '',
      'Please review the entities referenced in this session and propose any relevant world updates using the propose_entity_update tool.',
    ].join('\n')

    toggle()
    await sendMessage(contextMessage)
  } finally {
    isLaunchingQuill.value = false
  }
}

// --- Finish session dialog ---

const showFinishDialog = ref(false)

const activeEventCount = computed(() => events.value.filter(e => !e.deleted).length)
const acceptedProposalCount = computed(() => proposals.value.filter(p => p.status === 'accepted').length)

const newThreads = computed(() =>
  threads.value.filter(t => t.sourceSessionId === props.sessionId).length
)

const threadsConcluded = computed(() =>
  threads.value.filter(t => t.status === 'concluded' && t.concludedAt !== null).length
)

const developmentsAdded = computed(() => {
  let count = 0
  for (const devList of Object.values(developments.value)) {
    count += devList.filter(d => d.sessionId === props.sessionId).length
  }
  return count
})

const dialogSummary = computed(() => ({
  playerRecapSnippet: playerRecap.value ? playerRecap.value.slice(0, 80) + (playerRecap.value.length > 80 ? '...' : '') : '',
  timelineEventCount: activeEventCount.value,
  newThreads: newThreads.value,
  developmentsAdded: developmentsAdded.value,
  threadsConcluded: threadsConcluded.value,
  proposalsApplied: acceptedProposalCount.value,
}))

const isFinishing = ref(false)
const requiredSteps = ['timeline', 'followups', 'summary', 'threads', 'world']
// Mirrors the finish endpoint: with no open follow-ups the follow-ups step counts as done.
const noOpenFollowUps = computed(() => !assistState.value.followUps.some(item => item.status === 'open'))
const recapComplete = computed(() => requiredSteps.every(step => props.completedSteps.includes(step) || (step === 'followups' && noOpenFollowUps.value)))

async function handleFinish() {
  isFinishing.value = true
  try {
    await api.post(`/api/sessions/${props.sessionId}/finish`, {})
    router.push(`/sessions/${props.sessionId}/finished`)
  } finally {
    isFinishing.value = false
    showFinishDialog.value = false
  }
}
</script>

<template>
  <div class="ui-two-col world-step">
    <div>
      <template v-if="worldFollowUps.length">
        <h2 class="ui-section-heading">Flagged world updates <span class="ui-section-meta">From follow-ups you sent to World</span></h2>
        <ul class="ui-list">
          <li v-for="item in worldFollowUps" :key="item.id" class="ui-row">
            <span class="follow-up-text">{{ item.content }}</span>
            <div class="ui-row-actions">
              <button class="ui-text-btn" @click="setFollowUpStatus(item.id, 'resolved', { resolutionNote: 'World update completed' })">Mark updated</button>
            </div>
          </li>
        </ul>
      </template>

      <h2 class="ui-section-heading">Proposed entity updates <span class="ui-section-meta">Review each before it touches the vault</span></h2>
      <p v-if="!proposals.length" class="ui-help">No proposals yet. Ask Quill to read the timeline and suggest changes to NPCs, places and items.</p>
      <div v-else class="proposals-list">
        <AiProposalCard v-for="proposal in proposals" :key="proposal.id" :proposal-id="proposal.id" />
      </div>

      <div class="finish">
        <button class="ui-btn-outline finish-btn" :disabled="isFinishing || !recapComplete" @click="showFinishDialog = true">
          <Loader2 v-if="isFinishing" :size="13" class="spin" />
          <CheckCircle v-else :size="14" />
          {{ isFinishing ? 'Finishing…' : 'Finish session' }}
        </button>
        <p class="ui-help">{{ recapComplete ? 'Saves the recap and timeline to the vault and closes the session.' : 'Complete every recap step before finishing.' }}</p>
      </div>
    </div>

    <aside class="ui-rail">
      <div class="ui-field">
        <div class="ui-label ui-label-accent">Quill</div>
        <button class="ui-btn-outline quill" :disabled="isLaunchingQuill || aiState.isStreaming" @click="launchQuill">
          <Loader2 v-if="isLaunchingQuill" :size="14" class="spin" />
          <MessageSquare v-else :size="14" />
          {{ isLaunchingQuill ? 'Opening Quill…' : 'Propose world updates' }}
        </button>
        <p class="ui-help">Quill reviews the timeline and proposes entity updates in the chat panel.</p>
      </div>

      <div class="ui-field">
        <div class="ui-label">Referenced this session</div>
        <p v-if="entityGroups.length === 0" class="ui-help">No entities were linked in the timeline.</p>
        <dl v-else class="ui-facts">
          <div v-for="group in entityGroups" :key="group.type">
            <dt :style="{ color: getEntityColor(group.type).color }">{{ group.type }}</dt>
            <dd>
              <span v-for="(ent, i) in group.entities" :key="ent.entitySlug">{{ ent.entitySlug.replace(/-/g, ' ') }}<span class="count"> ×{{ ent.count }}</span><template v-if="i < group.entities.length - 1">, </template></span>
            </dd>
          </div>
        </dl>
      </div>
    </aside>

    <FinishSessionDialog
      :visible="showFinishDialog"
      :summary="dialogSummary"
      @confirm="handleFinish"
      @cancel="showFinishDialog = false"
    />
  </div>
</template>

<style scoped>
/* world-step-only pieces; shared looks live in assets/css/ui.css */
.follow-up-text { flex: 1; font-size: 13px; color: var(--text-secondary); }
.proposals-list { display: flex; flex-direction: column; gap: 12px; }
.finish { display: flex; align-items: center; gap: 16px; margin-top: 32px; padding-top: 18px; border-top: 1px solid var(--accent-line); }
.finish-btn { color: var(--green); border-color: color-mix(in srgb, var(--green) 45%, transparent); }
.finish-btn:hover:not(:disabled) { color: var(--green); background: color-mix(in srgb, var(--green) 10%, transparent); border-color: color-mix(in srgb, var(--green) 45%, transparent); }
.quill { align-self: flex-start; }
.count { color: var(--text-muted); font-size: 11px; }
.spin { animation: spin 1s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
</style>
