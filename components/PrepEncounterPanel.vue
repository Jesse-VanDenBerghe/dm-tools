<script setup lang="ts">
import { Plus, BookOpen } from '@lucide/vue'
import type { AdversaryInput, SessionReference } from '~/types/daggerheart'
import type { EntitySearchResult } from '~/types/entities'
import { isEncounterEntityType } from '~/utils/encounter'

const props = withDefaults(defineProps<{
  sessionId: number
  sceneSlugs?: string[]
  sceneNames?: Record<string, string>
}>(), {
  sceneSlugs: () => [],
  sceneNames: () => ({}),
})
const emit = defineEmits<{ changed: [] }>()
const { state, refresh, createReference, deleteReference, act } = useDaggerheartAssist(props.sessionId)
const quickFormOpen = ref(false)
const libraryOpen = ref(false)
const copies = ref(1)
const pending = ref(false)
const loading = ref(true)
const error = ref('')
const notice = ref('')

onMounted(async () => {
  try {
    await refresh()
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Could not load the encounter roster.'
  } finally {
    loading.value = false
  }
})

async function updateRoster(action: () => Promise<unknown>, message = '') {
  if (pending.value) return false
  pending.value = true
  error.value = ''
  notice.value = ''
  try {
    await action()
    notice.value = message
    emit('changed')
    return true
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Could not update the encounter roster.'
    return false
  } finally {
    pending.value = false
  }
}

async function addAdversary(input: AdversaryInput) {
  const saved = await updateRoster(() => createReference({
    referenceType: 'adversary',
    label: input.name,
    details: input.notes,
    maxHp: input.maxHp,
    maxStress: input.maxStress,
    armorSlots: input.armorSlots,
    evasion: input.evasion,
    thresholdMajor: input.thresholdMajor,
    thresholdSevere: input.thresholdSevere,
  }))
  if (saved) quickFormOpen.value = false
}

async function pullTemplate(entity: EntitySearchResult) {
  if (!isEncounterEntityType(entity.entityType)) return
  if (entity.entityType === 'adversary' && (!Number.isInteger(copies.value) || copies.value < 1 || copies.value > 100)) {
    error.value = 'Choose an adversary count from 1 to 100.'
    return
  }
  const saved = await updateRoster(() => act('reference-pull', {
    entityType: entity.entityType,
    entitySlug: entity.slug,
    count: entity.entityType === 'adversary' ? copies.value : 1,
  }), 'Prepared entry copied into the session roster.')
  if (saved) libraryOpen.value = false
}

async function pullScene(slug: string) {
  let count = 0
  const saved = await updateRoster(async () => {
    const result = await act<{ references: SessionReference[] }>('scene-references-pull', { sceneSlug: slug })
    count = result.references.length
  })
  if (saved) notice.value = count ? 'Scene encounter pulled into the session roster.' : 'This scene has no attached adversaries or environments.'
}
</script>

<template>
  <section class="encounter-panel">
    <header>
      <div>
        <span>Session copies</span>
        <h2>Encounter roster</h2>
      </div>
      <div class="roster-actions">
        <button type="button" class="library-btn" :disabled="pending" @click="libraryOpen = !libraryOpen"><BookOpen :size="12" /> Pull from library</button>
        <button type="button" :disabled="pending" @click="quickFormOpen = !quickFormOpen"><Plus :size="12" /> Quick adversary</button>
      </div>
    </header>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="loading" class="empty" role="status">Loading encounter roster...</p>
    <EncounterReferenceList v-else :references="state.references" removable :pending="pending" @remove="(id: number) => updateRoster(() => deleteReference(id))" />
    <p v-if="!loading && !state.references.length" class="empty">Pull prepared adversaries and environments from your library or from a scene.</p>

    <div v-if="sceneSlugs.length" class="scene-pulls">
      <span>From scenes</span>
      <button v-for="slug in [...new Set(sceneSlugs)]" :key="slug" type="button" :disabled="pending" @click="pullScene(slug)">{{ sceneNames[slug] ?? slug }}</button>
    </div>

    <div v-if="libraryOpen" class="library-picker">
      <div class="picker-heading">
        <label>Adversary copies <input v-model.number="copies" type="number" min="1" max="100" :disabled="pending" /></label>
        <span>Environments are copied once.</span>
      </div>
      <EntitySearch v-if="!pending" :entity-types="['adversary', 'environment']" :excluded-statuses="['draft', 'retired']" placeholder="Find a prepared adversary or environment..." selection-hint="pull" @select="pullTemplate" @close="libraryOpen = false" />
      <p v-else class="empty" role="status">Pulling into the roster...</p>
    </div>
    <AdversaryForm v-if="quickFormOpen && !pending" submit-label="Add to roster" @submit="addAdversary" @cancel="quickFormOpen = false" />
    <p v-if="notice" class="notice" role="status">{{ notice }}</p>
  </section>
</template>

<style scoped>
.encounter-panel { padding: 14px 0; border-top: 1px solid var(--accent-border); border-bottom: 1px solid var(--border); }
header { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; margin-bottom: 10px; }
header span { color: var(--text-secondary); font-size: 9px; }
h2 { margin: 1px 0 0; font-family: var(--font-display); font-size: 18px; font-weight: 400; color: var(--text-primary); }
.roster-actions { display: flex; gap: 8px; flex-wrap: wrap; }
.roster-actions button { display: inline-flex; align-items: center; gap: 5px; padding: 5px 8px; color: var(--text-secondary); font-size: 11px; border-color: var(--border); background: none; }
.roster-actions .library-btn { background: var(--accent-bg); border-color: var(--accent-border); color: var(--accent); }
.empty { padding: 8px 0; margin: 0; color: var(--text-secondary); font-size: 11px; }
.library-picker { margin-top: 12px; border: 1px solid var(--border); border-radius: var(--radius-md); max-height: 360px; overflow: auto; }
.picker-heading { display: flex; justify-content: space-between; align-items: center; padding: 8px 12px; gap: 12px; border-bottom: 1px solid var(--border); font-size: 10px; color: var(--text-secondary); }
.picker-heading label { display: flex; align-items: center; gap: 8px; }
.picker-heading input { width: 54px; padding: 3px 6px; font-size: 11px; }
.scene-pulls { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 10px; font-size: 10px; color: var(--text-secondary); }
.scene-pulls button { padding: 3px 7px; border-color: var(--border); background: var(--bg-secondary); font-size: 10px; color: var(--text-secondary); }
.error { color: var(--red); font-size: 12px; }
.notice { margin-top: 8px; color: var(--accent); font-size: 11px; }
button:disabled { opacity: .5; cursor: not-allowed; }
button:focus-visible, input:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
@media (max-width: 760px) { header { align-items: start; flex-direction: column; } }
</style>
