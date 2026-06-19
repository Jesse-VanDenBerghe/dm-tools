<script setup lang="ts">
const props = defineProps<{ proposalId: number }>()
const api = useApi()
const { openProposalReview } = useAiChat()

const { data: proposal } = await useAsyncData(`proposal-${props.proposalId}`, () =>
  api.get<{
    id: number
    entityType: string
    slug: string
    changes: string
    reasoning: string
    status: string
  }>(`/api/ai/proposals/${props.proposalId}`),
)

const changes = computed(() => {
  if (!proposal.value) return []
  return JSON.parse(proposal.value.changes) as Array<{ field: string; new: unknown }>
})

const entityName = computed(() => {
  const nameChange = changes.value.find(c => c.field === 'name')
  return nameChange ? String(nameChange.new) : proposal.value?.slug ?? ''
})

const entityType = computed(() => proposal.value?.entityType ?? '')
const entityColor = useEntityColor(entityType)
</script>

<template>
  <div v-if="proposal" class="proposal-card" @click="openProposalReview(proposal.id)">
    <div class="proposal-card-header">
      <span class="proposal-badge" :style="{ color: entityColor.color, background: entityColor.bg }">
        {{ proposal.entityType }}
      </span>
      <span class="proposal-entity">{{ entityName }}</span>
    </div>
    <div v-if="proposal.reasoning" class="proposal-reasoning">{{ proposal.reasoning }}</div>
    <div class="proposal-changes">
      <span class="proposal-changes-label">Changes</span>
      <span class="proposal-changes-list">{{ changes.map(c => c.field).join(' · ') }}</span>
    </div>
    <button class="proposal-review-btn" :class="{ resolved: proposal.status !== 'pending' }">
      {{ proposal.status === 'pending' ? `Review ${changes.length} Changes` : proposal.status }}
    </button>
  </div>
</template>

<style scoped>
.proposal-card {
  border: 1px solid rgba(208, 152, 92, 0.25); border-radius: 10px;
  background: rgba(15, 26, 36, 0.8); padding: 14px 16px; cursor: pointer;
  transition: border-color var(--transition-fast);
}
.proposal-card:hover { border-color: var(--accent); }
.proposal-card-header { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
.proposal-badge {
  font-size: 9px; font-weight: 600; text-transform: uppercase;
  letter-spacing: 0.5px; padding: 2px 8px; border-radius: 4px;
}
.proposal-entity {
  font-family: var(--font-display);
  font-size: 13px; color: var(--text-primary);
}
.proposal-reasoning {
  font-size: 11px; color: var(--text-secondary); margin-bottom: 10px;
  line-height: 1.5; overflow: hidden; display: -webkit-box;
  -webkit-line-clamp: 2; -webkit-box-orient: vertical;
}
.proposal-changes { margin-bottom: 12px; }
.proposal-changes-label {
  display: block;
  font-family: var(--font-display);
  font-size: 9px; text-transform: uppercase;
  letter-spacing: 1px; color: var(--accent);
  margin-bottom: 3px;
}
.proposal-changes-list {
  font-size: 11px; color: var(--text-muted);
}
.proposal-review-btn {
  width: 100%; background: var(--accent); color: var(--bg-primary);
  border: none; border-radius: 6px; padding: 8px 0;
  font-size: 11px; font-weight: 600; cursor: pointer; text-align: center;
  transition: background var(--transition-fast);
}
.proposal-review-btn:hover { background: var(--accent-hover); }
.proposal-review-btn.resolved {
  background: var(--bg-tertiary); color: var(--text-secondary);
  text-transform: capitalize;
}
</style>
