<script setup lang="ts">
import { tokenInitials } from '~/utils/tokenInitials'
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

const { name: currentName } = useEntityName(computed(() => proposal.value?.entityType), computed(() => proposal.value?.slug))
const entityName = computed(() => {
  const nameChange = changes.value.find(c => c.field === 'name')
  return nameChange ? String(nameChange.new) : currentName.value || proposal.value?.slug || ''
})
const isNew = computed(() => changes.value.some(c => c.field === 'slug'))
const { tokenFor } = useEntityTokens()
const token = computed(() => tokenFor(proposal.value?.entityType, proposal.value?.slug))

const entityType = computed(() => proposal.value?.entityType ?? '')
const entityColor = useEntityColor(entityType)
</script>

<template>
  <button v-if="proposal" type="button" class="proposal-card ui-art-row compact" @click="openProposalReview(proposal.id)">
    <ArtStrip :image="token" :entity-type="proposal.entityType" :initials="tokenInitials(entityName)" />
    <div class="ui-art-text">
      <span class="ui-label" :style="{ color: entityColor.color }">{{ isNew ? 'New ' : '' }}{{ proposal.entityType }}</span>
      <span class="ui-art-name">{{ entityName }}</span>
      <span v-if="proposal.reasoning" class="proposal-reasoning">{{ proposal.reasoning }}</span>
      <span class="proposal-foot">
        <span class="ui-row-meta">{{ changes.map(c => c.field).join(' · ') }}</span>
        <span v-if="proposal.status === 'pending'" class="ui-btn-outline review">Review {{ changes.length }} change{{ changes.length === 1 ? '' : 's' }}</span>
        <span v-else class="ui-chip" :class="`status-${proposal.status}`">{{ proposal.status }}</span>
      </span>
    </div>
  </button>
</template>

<style scoped>
/* art row look and button reset from .ui-art-row (assets/css/ui.css); here only the card details */
.proposal-card { padding: 0 12px 0 8px; }
.proposal-card .ui-art-text { gap: 4px; }
.proposal-reasoning {
  font-size: 12px; line-height: 1.55; color: var(--text-secondary);
  overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical;
}
.proposal-foot { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 4px; }
.review { padding: 3px 12px; font-size: 12px; }
.ui-chip { text-transform: capitalize; }
.status-accepted { color: var(--green); border-color: color-mix(in srgb, var(--green) 45%, transparent); }
.status-rejected { color: var(--text-muted); }
</style>
