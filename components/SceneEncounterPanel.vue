<script setup lang="ts">
import { Plus, Trash2 } from '@lucide/vue'
import type { EntitySearchResult } from '~/types/entities'
import { isEncounterEntityType, readSceneEncounterLinks, type SceneEncounterLinks } from '~/utils/encounter'

const props = withDefaults(defineProps<{
  sceneSlug: string
  sceneData: Record<string, unknown>
  editable?: boolean
  sessionId?: number
  combatStarting?: boolean
}>(), { editable: false, combatStarting: false })

const emit = defineEmits<{
  updated: [data: Record<string, unknown>]
  startCombat: [sceneSlug: string]
}>()
const api = useApi()
const { open } = useSlideOver()
const pickerOpen = ref(false)
const pending = ref(false)
const error = ref('')
const referenceError = ref('')
const names = ref<Record<string, string>>({})
const artUrls = ref<Record<string, string>>({})
let loadId = 0

const attachmentState = computed(() => {
  try {
    return { links: readSceneEncounterLinks(props.sceneData), error: '' }
  } catch (cause) {
    return { links: null, error: cause instanceof Error ? cause.message : 'Could not read the scene encounter.' }
  }
})
const links = computed(() => attachmentState.value.links)
const hasReferences = computed(() => !!(links.value?.adversaries.length || links.value?.environments.length))

watch(links, async (value) => {
  const id = ++loadId
  referenceError.value = ''
  if (!value) return
  try {
    const references = [
      ...value.adversaries.map(entry => ({ type: 'adversary', slug: entry.slug })),
      ...value.environments.map(slug => ({ type: 'environment', slug })),
    ]
    const entries = await Promise.all(references.map(async ({ type, slug }) => {
      const entity = await api.get<{ data: Record<string, unknown> }>(`/api/vault/${type}/${encodeURIComponent(slug)}`)
      return [`${type}:${slug}`, String(entity.data.name ?? slug)] as const
    }))
    if (id === loadId) names.value = Object.fromEntries(entries)
  } catch (cause) {
    if (id === loadId) referenceError.value = cause instanceof Error ? cause.message : 'Could not load the attached encounter entries.'
  }
}, { immediate: true })

// One lookup per distinct adversary slug; lists are short. Only on the Run screen, where the art controls exist.
const artReveal = inject('artReveal', null)
let artLoadId = 0
async function loadArt() {
  if (!artReveal) return
  const id = ++artLoadId
  const slugs = [...new Set(links.value?.adversaries.map(a => a.slug) ?? [])]
  const found = await Promise.all(slugs.map(async (slug) => {
    try {
      const r = await api.get<{ filename: string | null }>(`/api/table/images?ownerType=adversary_token&ownerRef=${encodeURIComponent(slug)}`)
      return [slug, r.filename ? `/api/table/images/${r.filename}` : ''] as const
    } catch { return [slug, ''] as const }
  }))
  if (id === artLoadId) artUrls.value = Object.fromEntries(found.filter(([, url]) => url))
}
const onVisible = () => { if (document.visibilityState !== 'hidden') loadArt() }
watch(() => links.value?.adversaries.map(a => a.slug).join('|'), loadArt, { immediate: true })
onMounted(() => document.addEventListener('visibilitychange', onVisible))
onUnmounted(() => document.removeEventListener('visibilitychange', onVisible))

async function save(next: SceneEncounterLinks) {
  if (pending.value) return false
  pending.value = true
  error.value = ''
  try {
    readSceneEncounterLinks({ adversaries: next.adversaries, environments: next.environments })
    const updated = await api.put<{ data: Record<string, unknown> }>(`/api/vault/scene/${encodeURIComponent(props.sceneSlug)}`, { data: next })
    emit('updated', updated.data)
    return true
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Could not save the scene encounter.'
    return false
  } finally {
    pending.value = false
  }
}

async function attach(entity: EntitySearchResult) {
  if (!links.value || !isEncounterEntityType(entity.entityType)) return
  const next = {
    adversaries: links.value.adversaries.map(entry => ({ ...entry })),
    environments: [...links.value.environments],
  }
  if (entity.entityType === 'adversary') {
    const existing = next.adversaries.find(entry => entry.slug === entity.slug)
    if (existing) existing.count++
    else next.adversaries.push({ slug: entity.slug, count: 1 })
  } else if (!next.environments.includes(entity.slug)) {
    next.environments.push(entity.slug)
  }
  if (await save(next)) pickerOpen.value = false
}

async function changeCount(slug: string, event: Event) {
  if (!links.value) return
  const input = event.target as HTMLInputElement
  const previous = links.value.adversaries.find(entry => entry.slug === slug)
  const count = Number(input.value)
  if (previous) input.value = String(previous.count)
  if (!Number.isInteger(count) || count < 1 || count > 100) {
    error.value = 'Choose an adversary count from 1 to 100.'
    return
  }
  await save({
    ...links.value,
    adversaries: links.value.adversaries.map(entry => entry.slug === slug ? { ...entry, count } : entry),
  })
}

async function remove(type: 'adversary' | 'environment', slug: string) {
  if (!links.value) return
  await save({
    adversaries: links.value.adversaries.filter(entry => type !== 'adversary' || entry.slug !== slug),
    environments: links.value.environments.filter(entry => type !== 'environment' || entry !== slug),
  })
}

</script>

<template>
  <section v-if="editable || hasReferences || attachmentState.error" class="scene-encounter">
    <header>
      <div>
        <span>Prepared for this scene</span>
        <h3>Adversaries &amp; environments</h3>
      </div>
      <button v-if="editable" type="button" :disabled="pending || !links" @click="pickerOpen = !pickerOpen"><Plus :size="12" /> Attach from library</button>
    </header>
    <p v-if="error || referenceError || attachmentState.error" class="error" role="alert">{{ error || referenceError || attachmentState.error }}</p>
    <template v-if="links">
      <div v-for="entry in links.adversaries" :key="`adversary:${entry.slug}`" class="attached-row">
        <span class="kind adversary">Adversary</span>
        <button class="reference-name" type="button" @click="open('adversary', entry.slug)">{{ names[`adversary:${entry.slug}`] ?? entry.slug }}</button>
        <input v-if="editable" type="number" min="1" max="100" :value="entry.count" :disabled="pending" :aria-label="`Count for ${names[`adversary:${entry.slug}`] ?? entry.slug}`" @change="changeCount(entry.slug, $event)" />
        <span v-else class="count">&times; {{ entry.count }}</span>
        <RevealToggle :owner="{ ownerType: 'adversary_token', ownerRef: entry.slug }" :art-url="artUrls[entry.slug]" :name="names[`adversary:${entry.slug}`]" />
        <button v-if="editable" type="button" class="remove-btn" :disabled="pending" :aria-label="`Detach ${entry.slug}`" @click="remove('adversary', entry.slug)"><Trash2 :size="12" /></button>
      </div>
      <div v-for="slug in links.environments" :key="`environment:${slug}`" class="attached-row">
        <span class="kind environment">Environment</span>
        <button class="reference-name" type="button" @click="open('environment', slug)">{{ names[`environment:${slug}`] ?? slug }}</button>
        <button v-if="editable" type="button" class="remove-btn" :disabled="pending" :aria-label="`Detach ${slug}`" @click="remove('environment', slug)"><Trash2 :size="12" /></button>
      </div>
      <p v-if="!hasReferences" class="empty">Attach reusable stat blocks without copying them into the scene text.</p>
      <div v-if="pickerOpen && editable && !pending" class="library-picker">
        <EntitySearch :entity-types="['adversary', 'environment']" :excluded-statuses="['retired', 'draft']" placeholder="Find an adversary or environment..." selection-hint="attach" @select="attach" @close="pickerOpen = false" />
      </div>
      <button v-if="sessionId && hasReferences" type="button" class="start-combat-btn" :disabled="pending || combatStarting" @click="emit('startCombat', sceneSlug)">{{ combatStarting ? 'Starting combat...' : 'Start combat' }}</button>
    </template>
  </section>
</template>

<style scoped>
.scene-encounter { margin: 18px 0; padding: 14px 0; border-top: 1px solid var(--accent-border); border-bottom: 1px solid var(--border); }
header { display: flex; justify-content: space-between; align-items: end; gap: 12px; margin-bottom: 10px; }
header span { color: var(--text-secondary); font-size: 9px; }
h3 { margin: 2px 0 0; color: var(--text-primary); font-family: var(--font-display); font-size: 18px; font-weight: 400; }
header button, .start-combat-btn { padding: 5px 8px; display: inline-flex; align-items: center; gap: 5px; color: var(--accent); background: var(--accent-bg); border-color: var(--accent-border); font-size: 11px; }
.attached-row { display: flex; align-items: center; gap: 10px; padding: 9px 0; border-top: 1px solid var(--border); }
.kind { min-width: 75px; font-size: 9px; }
.adversary { color: var(--entity-adversary); }
.environment { color: var(--entity-environment); }
.reference-name { flex: 1; min-width: 0; padding: 0; border: none; background: none; text-align: left; color: var(--text-primary); font-size: 12px; overflow-wrap: anywhere; }
.reference-name:hover { color: var(--accent); }
input { width: 54px; padding: 4px 6px; font-size: 11px; }
.count { font-size: 11px; color: var(--text-secondary); }
.remove-btn { padding: 3px; background: none; border: none; color: var(--text-secondary); }
.remove-btn:hover { color: var(--red); }
.library-picker { margin-top: 10px; border: 1px solid var(--border); border-radius: var(--radius-md); max-height: 320px; overflow: auto; }
.start-combat-btn { margin-top: 10px; }
.empty { font-size: 11px; color: var(--text-secondary); }
.error { font-size: 12px; color: var(--red); margin-bottom: 8px; }
button:disabled, input:disabled { opacity: .5; cursor: not-allowed; }
button:focus-visible, input:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
@media (max-width: 600px) { header { align-items: start; flex-direction: column; } }
</style>
