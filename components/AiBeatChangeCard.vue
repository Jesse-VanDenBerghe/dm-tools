<script setup lang="ts">
import { Plus, Pencil, Trash2, ArrowRight, ChevronDown, ChevronUp } from '@lucide/vue'
import { diffWords } from 'diff'
import { beatChangeLabels, type BeatChangePayload } from '~/utils/beatChange'

const props = defineProps<{ change: BeatChangePayload }>()

const expanded = ref(false)
const sceneSlug = computed(() => props.change.sceneSlug)
const { name: currentName } = useEntityName(computed(() => 'scene'), sceneSlug)
const sceneName = computed(() => currentName.value || props.change.sceneSlug)
const entityColor = useEntityColor(computed(() => 'scene'))
const labels = computed(() => beatChangeLabels(props.change))

const titleChanged = computed(() => {
  const before = props.change.before?.title
  const after = props.change.after?.title
  return props.change.action === 'update' && before !== undefined && after !== undefined && before !== after
})

const wordDiffParts = computed(() => {
  if (props.change.action !== 'update') return null
  const before = props.change.before?.description
  const after = props.change.after?.description
  if (before === undefined || after === undefined || before === after) return null
  return diffWords(before, after)
})

const anchorChanged = computed(() => {
  const before = props.change.before?.anchorHeader
  const after = props.change.after?.anchorHeader
  return props.change.action === 'update' && before !== undefined && after !== undefined && before !== after
})

const orderChanged = computed(() => {
  const before = props.change.before?.sortOrder
  const after = props.change.after?.sortOrder
  return props.change.action === 'update' && before !== undefined && after !== undefined && before !== after
})

const deletedTitle = computed(() => props.change.before?.title)
const deletedDescription = computed(() => {
  if (props.change.before?.description) return props.change.before.description
  if (!deletedTitle.value && props.change.before?.id !== undefined) {
    return `${labels.value.kindLabel} #${props.change.before.id}`
  }
  return ''
})

const previewTextLength = computed(() => {
  if (props.change.action === 'create') {
    return (props.change.after?.title?.length ?? 0) + (props.change.after?.description?.length ?? 0)
  }
  if (props.change.action === 'delete') {
    return (deletedTitle.value?.length ?? 0) + deletedDescription.value.length
  }
  return (props.change.before?.description?.length ?? 0) + (props.change.after?.description?.length ?? 0)
})
const hasExpandableText = computed(() => previewTextLength.value > 0)
</script>

<template>
  <div
    class="beat-change-card"
    :class="[`action-${change.action}`, { expanded }]"
  >
    <div class="card-top">
      <span class="ui-chip action-badge" :class="`action-${change.action}`">
        <Plus v-if="change.action === 'create'" :size="10" />
        <Pencil v-else-if="change.action === 'update'" :size="10" />
        <Trash2 v-else :size="10" />
        {{ labels.actionLabel }}
      </span>
      <span class="ui-label card-kind" :style="{ color: entityColor.color }">{{ labels.kindLabel }}</span>
      <NuxtLink :to="`/world/scene/${change.sceneSlug}`" class="scene-link" @click.stop>
        {{ sceneName }}
      </NuxtLink>
      <span class="saved-tag">Saved</span>
      <button
        v-if="hasExpandableText"
        type="button"
        class="expand-btn"
        :aria-expanded="expanded"
        :aria-label="expanded ? 'Collapse change details' : 'Expand change details'"
        @click.stop="expanded = !expanded"
      >
        <ChevronUp v-if="expanded" :size="12" />
        <ChevronDown v-else :size="12" />
      </button>
    </div>

    <div v-if="change.kind === 'beat_outcome' && change.beatDescription" class="parent-beat">
      On beat: {{ change.beatDescription }}
    </div>

    <!-- Create visual -->
    <div
      v-if="change.action === 'create'"
      class="visual-block visual-add"
      @click="hasExpandableText && (expanded = !expanded)"
    >
      <div class="visual-preview" :class="{ clamped: !expanded }">
        <div v-if="change.after?.title" class="visual-title">{{ change.after.title }}</div>
        <div v-if="change.after?.description" class="visual-body">{{ change.after.description }}</div>
      </div>
      <div v-if="change.after?.anchorHeader" class="meta-pills">
        <span class="ui-chip">Section: {{ change.after.anchorHeader }}</span>
      </div>
    </div>

    <!-- Update visual -->
    <div v-else-if="change.action === 'update'" class="visual-update">
      <div v-if="titleChanged" class="title-diff">
        <del class="diff-del">{{ change.before!.title }}</del>
        <ArrowRight :size="11" class="diff-arrow" />
        <ins class="diff-add">{{ change.after!.title }}</ins>
      </div>
      <div v-else-if="change.after?.title" class="visual-title">{{ change.after.title }}</div>

      <div
        v-if="wordDiffParts"
        class="visual-block visual-diff"
        @click="expanded = !expanded"
      >
        <div class="visual-preview" :class="{ clamped: !expanded }">
          <template v-for="(part, i) in wordDiffParts" :key="i">
            <del v-if="part.removed" class="diff-del">{{ part.value }}</del>
            <ins v-else-if="part.added" class="diff-add">{{ part.value }}</ins>
            <span v-else>{{ part.value }}</span>
          </template>
        </div>
      </div>
      <div
        v-else-if="change.after?.description"
        class="visual-block visual-neutral"
        @click="expanded = !expanded"
      >
        <div class="visual-preview" :class="{ clamped: !expanded }">
          {{ change.after.description }}
        </div>
      </div>

      <div v-if="anchorChanged || orderChanged" class="meta-pills">
        <span v-if="anchorChanged" class="ui-chip">
          Section: {{ change.before!.anchorHeader ?? 'Unanchored' }} → {{ change.after!.anchorHeader ?? 'Unanchored' }}
        </span>
        <span v-if="orderChanged" class="ui-chip">
          Order: #{{ change.before!.sortOrder! + 1 }} → #{{ change.after!.sortOrder! + 1 }}
        </span>
      </div>
    </div>

    <!-- Delete visual -->
    <div
      v-else
      class="visual-block visual-del"
      @click="hasExpandableText && (expanded = !expanded)"
    >
      <div class="visual-preview" :class="{ clamped: !expanded }">
        <div v-if="deletedTitle" class="visual-title diff-del">{{ deletedTitle }}</div>
        <div v-if="deletedDescription" class="visual-body diff-del">{{ deletedDescription }}</div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.beat-change-card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 7px 10px 7px 11px;
  border-radius: var(--radius-sm);
  background: var(--bg-secondary);
  border: 1px solid var(--border);
  border-left: 2px solid var(--accent);
}
.beat-change-card.action-create { border-left-color: var(--green); }
.beat-change-card.action-update { border-left-color: var(--accent); }
.beat-change-card.action-delete { border-left-color: var(--red); }

.card-top {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.card-kind { flex-shrink: 0; }
.action-badge {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-weight: 500;
}
.action-badge.action-create { color: var(--green); border-color: color-mix(in srgb, var(--green) 45%, transparent); background: var(--green-bg); }
.action-badge.action-update { color: var(--accent); border-color: var(--accent-line-strong); background: var(--accent-bg); }
.action-badge.action-delete { color: var(--red); border-color: color-mix(in srgb, var(--red) 45%, transparent); background: var(--red-bg); }

.scene-link {
  font-family: var(--font-display);
  font-size: 13px;
  color: var(--text-primary);
  text-decoration: none;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
  flex: 1;
}
.scene-link:hover { color: var(--accent); text-decoration: underline; }
.saved-tag { font-size: 10px; color: var(--text-muted); flex-shrink: 0; }

.expand-btn {
  background: none;
  border: none;
  padding: 2px;
  color: var(--text-muted);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
}
.expand-btn:hover { color: var(--text-primary); }

.parent-beat {
  font-size: 11px;
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.visual-block {
  font-size: 12px;
  line-height: 1.4;
  padding: 4px 7px;
  border-radius: var(--radius-sm);
  background: var(--bg-primary);
  color: var(--text-secondary);
  cursor: pointer;
}
.visual-add { background: var(--green-bg); color: var(--text-primary); }
.visual-del { background: var(--red-bg); }
.visual-diff, .visual-neutral { color: var(--text-primary); }
.visual-update { display: flex; flex-direction: column; gap: 4px; }

.visual-preview.clamped {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.visual-title { font-weight: 600; color: var(--text-primary); margin-bottom: 1px; }
.title-diff { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; font-size: 12px; }
.diff-arrow { color: var(--text-muted); flex-shrink: 0; }

.diff-del {
  background: var(--red-bg);
  color: var(--red);
  text-decoration: line-through;
  padding: 0 2px;
  border-radius: 2px;
}
.diff-add {
  background: var(--green-bg);
  color: var(--green);
  text-decoration: none;
  padding: 0 2px;
  border-radius: 2px;
}

.meta-pills { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 4px; }
</style>
