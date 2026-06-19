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
    <div class="proposal-chips">
      <span v-for="c in changes" :key="c.field" class="proposal-chip">{{ c.field }}</span>
    </div>
    <button class="proposal-review-btn" :class="{ resolved: proposal.status !== 'pending' }">
      {{ proposal.status === 'pending' ? `Review ${changes.length} Changes` : proposal.status }}
    </button>
  </div>
</template>

<style scoped>
.proposal-card {
  border: 1px solid var(--accent-border); border-radius: var(--radius-lg);
  background: var(--bg-primary); padding: 14px 16px; cursor: pointer;
  transition: border-color var(--transition-fast), box-shadow var(--transition-fast);
}
.proposal-card:hover { border-color: var(--accent); box-shadow: var(--shadow-sm); }
.proposal-card-header { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
.proposal-badge {
  font-size: 10px; font-weight: 700; text-transform: uppercase;
  letter-spacing: 0.5px; padding: 2px 8px; border-radius: 4px;
}
.proposal-entity { font-weight: 600; font-size: 13px; }
.proposal-reasoning {
  font-size: 12px; color: var(--text-secondary); margin-bottom: 8px;
  line-height: 1.5; overflow: hidden; display: -webkit-box;
  -webkit-line-clamp: 2; -webkit-box-orient: vertical;
}
.proposal-chips { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 10px; }
.proposal-chip {
  font-size: 11px; padding: 2px 8px; border-radius: 4px;
  background: var(--bg-tertiary); border: 1px solid var(--border); color: var(--text-secondary);
}
.proposal-review-btn {
  width: 100%; background: var(--accent); color: var(--bg-primary);
  border: none; border-radius: var(--radius-md); padding: 9px 0;
  font-size: 12px; font-weight: 600; cursor: pointer; text-align: center;
  transition: background var(--transition-fast);
}
.proposal-review-btn:hover { background: var(--accent-hover); }
.proposal-review-btn.resolved {
  background: var(--bg-tertiary); color: var(--text-secondary);
  text-transform: capitalize;
}
</style>
