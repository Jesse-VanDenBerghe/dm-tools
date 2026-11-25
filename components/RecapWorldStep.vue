<script setup lang="ts">
import { MessageSquare, Loader2 } from '@lucide/vue'
import type { TimelineEventEntity } from '~/server/utils/db'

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

    const activeEvents = events.value.filter(e => !e.deleted)
    const timelineLines: string[] = []
    for (const e of activeEvents) {
      const time = new Date(e.createdAt + 'Z').toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      const text = e.editedContent ?? e.content
      if (e.eventType === 'scene_activated') {
        timelineLines.push(`\n[${time}] === Scene Start: ${text} ===`)
      } else if (e.eventType === 'scene_closed') {
        timelineLines.push(`[${time}] === Scene End: ${text} ===`)
      } else {
        timelineLines.push(`[${time}] ${text}`)
      }
    }
    const timelineText = timelineLines.join('\n')

    const contextMessage = [
      `Context for Session ${props.sessionId} world update review:`,
      '',
      '## Session Timeline',
      timelineText || '(no timeline events)',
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
const recapComplete = computed(() => requiredSteps.every(step => props.completedSteps.includes(step)))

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
  <div class="world-step">
    <div v-if="worldFollowUps.length" class="section world-follow-ups">
      <div class="section-label">Flagged world updates</div>
      <div v-for="item in worldFollowUps" :key="item.id" class="world-follow-up">
        <span>{{ item.content }}</span>
        <button @click="setFollowUpStatus(item.id, 'resolved', { resolutionNote: 'World update completed' })">Mark updated</button>
      </div>
    </div>

    <!-- Entity reference list -->
    <div class="section">
      <div class="section-label">Entities Referenced This Session</div>
      <div v-if="entityGroups.length === 0" class="empty-hint">
        No entities were tagged in the timeline.
      </div>
      <div v-else class="entity-groups">
        <div v-for="group in entityGroups" :key="group.type" class="entity-group">
          <div class="group-type-label" :style="{ color: getEntityColor(group.type).color }">
            {{ group.type }}
          </div>
          <div class="entity-list">
            <div v-for="ent in group.entities" :key="ent.entitySlug" class="entity-row">
              <span
                class="entity-dot"
                :style="{ background: getEntityColor(ent.entityType).color }"
              />
              <span class="entity-name">{{ ent.entitySlug.replace(/-/g, ' ') }}</span>
              <span class="entity-count">x{{ ent.count }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Quill launcher -->
    <div class="quill-bar">
      <button
        class="quill-btn"
        :disabled="isLaunchingQuill || aiState.isStreaming"
        @click="launchQuill"
      >
        <Loader2 v-if="isLaunchingQuill" :size="14" class="spin" />
        <MessageSquare v-else :size="14" />
        {{ isLaunchingQuill ? 'Opening Quill...' : 'Launch Quill for World Updates' }}
      </button>
      <span class="quill-hint">Quill will review the timeline and propose entity updates</span>
    </div>

    <!-- Proposals -->
    <div v-if="proposals.length > 0" class="proposals-section">
      <div class="section-label">Pending Entity Proposals</div>
      <div class="proposals-list">
        <AiProposalCard
          v-for="proposal in proposals"
          :key="proposal.id"
          :proposal-id="proposal.id"
        />
      </div>
    </div>

    <!-- Finish button -->
    <div class="finish-bar">
      <button
        class="finish-btn"
        :disabled="isFinishing || !recapComplete"
        @click="showFinishDialog = true"
      >
        <Loader2 v-if="isFinishing" :size="13" class="spin" />
        {{ isFinishing ? 'Finishing...' : 'Finish Session' }}
      </button>
      <span v-if="!recapComplete" class="finish-hint">Complete every recap step before finishing.</span>
    </div>

    <!-- Finish dialog -->
    <FinishSessionDialog
      :visible="showFinishDialog"
      :summary="dialogSummary"
      @confirm="handleFinish"
      @cancel="showFinishDialog = false"
    />
  </div>
</template>

<style scoped>
.world-step {
  display: flex;
  flex-direction: column;
  gap: 28px;
}

/* Section */
.section {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.section-label {
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: 1px;
  color: var(--accent);
  font-weight: 600;
}

.empty-hint {
  font-size: 12px;
  color: var(--text-muted);
  font-style: italic;
}
.world-follow-ups {
  border: 1px solid rgba(208, 152, 92, .25);
  border-radius: var(--radius-md);
  padding: 12px;
}
.world-follow-up { display: flex; align-items: center; gap: 10px; color: var(--text-secondary); font-size: 12px; }
.world-follow-up span { flex: 1; }
.world-follow-up button {
  border: 1px solid var(--border); background: none; color: var(--green);
  border-radius: var(--radius-sm); padding: 4px 8px; font: inherit; font-size: 10px; cursor: pointer;
}

/* Entity groups */
.entity-groups {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.entity-group {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.group-type-label {
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.6px;
  font-weight: 600;
}

.entity-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.entity-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 0;
}

.entity-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
}

.entity-name {
  font-size: 13px;
  color: var(--text-primary);
  text-transform: capitalize;
  flex: 1;
}

.entity-count {
  font-size: 10px;
  color: var(--text-muted);
}

/* Quill bar */
.quill-bar {
  display: flex;
  align-items: center;
  gap: 12px;
}

.quill-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  background: none;
  border: 1px solid var(--accent);
  color: var(--accent);
  font-size: 12px;
  font-family: inherit;
  padding: 6px 14px;
  border-radius: var(--radius-md);
  cursor: pointer;
  transition: background var(--transition-fast);
  flex-shrink: 0;
}

.quill-btn:hover:not(:disabled) {
  background: rgba(208, 152, 92, 0.1);
}

.quill-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.quill-hint {
  font-size: 11px;
  color: var(--text-muted);
}

/* Proposals section */
.proposals-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.proposals-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

/* Finish bar */
.finish-bar {
  display: flex;
  justify-content: flex-end;
  padding-top: 8px;
  border-top: 1px solid var(--border);
}
.finish-hint { color: var(--text-muted); font-size: 10px; align-self: center; }

.finish-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  background: rgba(80, 138, 112, 0.12);
  border: 1px solid rgba(80, 138, 112, 0.3);
  color: var(--green);
  font-size: 13px;
  font-family: inherit;
  padding: 8px 20px;
  border-radius: var(--radius-md);
  cursor: pointer;
  transition: background var(--transition-fast), border-color var(--transition-fast);
}

.finish-btn:hover:not(:disabled) {
  background: rgba(80, 138, 112, 0.22);
  border-color: rgba(80, 138, 112, 0.5);
}

.finish-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* Spinner */
.spin {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
</style>
