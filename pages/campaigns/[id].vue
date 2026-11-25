<script setup lang="ts">
import { ArrowLeft, Save, RotateCcw } from '@lucide/vue'

const route = useRoute()
const api = useApi()
const { request: campaignRegistry, refresh: refreshRegistry } = useCampaignRegistry()
const id = Number(route.params.id)

interface CampaignDetail {
  id: number
  name: string
  slug: string
  vaultSubPath: string
  createdAt: string
  entityPaths: Record<string, string>
}

const { data: campaign, refresh } = await useAsyncData(`campaign-${id}`, () =>
  api.get<CampaignDetail>(`/api/campaigns/${id}`)
)

const { data: registry } = campaignRegistry
const isActive = computed(() => registry.value?.settings.active_campaign_id === String(id))

const name = ref('')
const vaultSubPath = ref('')
const entityPaths = ref<Record<string, string>>({})
const saving = ref(false)
const saved = ref(false)
const error = ref('')

const ENTITY_LABELS: Record<string, string> = {
  npc: 'NPCs',
  location: 'Locations',
  faction: 'Factions',
  item: 'Items',
  lore: 'Lore',
  scene: 'Scenes',
  adversary: 'Adversaries',
  environment: 'Environments',
  session: 'Sessions',
}

function resetForm() {
  if (!campaign.value) return
  name.value = campaign.value.name
  vaultSubPath.value = campaign.value.vaultSubPath
  entityPaths.value = { ...campaign.value.entityPaths }
  saved.value = false
  error.value = ''
}

watch(campaign, resetForm, { immediate: true })

const hasChanges = computed(() => {
  if (!campaign.value) return false
  if (name.value !== campaign.value.name) return true
  if (vaultSubPath.value !== campaign.value.vaultSubPath) return true
  for (const [type, path] of Object.entries(entityPaths.value)) {
    if (path !== campaign.value.entityPaths[type]) return true
  }
  return false
})

async function save() {
  if (!name.value.trim() || !vaultSubPath.value.trim()) return
  saving.value = true
  saved.value = false
  error.value = ''
  try {
    await api.put(`/api/campaigns/${id}`, {
      name: name.value.trim(),
      vaultSubPath: vaultSubPath.value.trim(),
      entityPaths: entityPaths.value,
    })
    await Promise.all([refresh(), refreshRegistry()])
    saved.value = true
  } catch (e: unknown) {
    const err = e as { data?: { statusMessage?: string } }
    error.value = err.data?.statusMessage ?? 'Failed to save'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="campaign-detail">
    <Teleport to="#page-title">
      <NuxtLink to="/settings" class="back-link"><ArrowLeft :size="14" /></NuxtLink>
      <h1 class="topbar-h1">Campaign Settings</h1>
    </Teleport>

    <div v-if="!campaign" class="empty">Campaign not found.</div>

    <template v-else>
      <section class="detail-section">
        <h2>General</h2>
        <div class="field">
          <label>Name</label>
          <input v-model="name" placeholder="Campaign name" />
        </div>
        <div class="field">
          <label>Vault Sub-Path</label>
          <input v-model="vaultSubPath" placeholder="e.g. my-campaign" />
          <p class="field-hint">Subfolder inside your Obsidian vault for this campaign's files.</p>
        </div>
        <div class="field">
          <label>Slug</label>
          <span class="readonly-value">{{ campaign.slug }}</span>
        </div>
        <div class="field">
          <label>Created</label>
          <span class="readonly-value">{{ new Date(campaign.createdAt).toLocaleDateString() }}</span>
        </div>
      </section>

      <section class="detail-section">
        <h2>Entity Paths</h2>
        <p class="section-desc">Directory paths relative to the campaign's vault sub-path where each entity type is stored.</p>
        <div class="entity-paths">
          <div v-for="(path, type) in entityPaths" :key="type" class="field field-inline">
            <label>{{ ENTITY_LABELS[type as string] ?? type }}</label>
            <input v-model="entityPaths[type as string]" />
          </div>
        </div>
      </section>

      <section class="detail-section">
        <h2>Table Image</h2>
        <TableImageDrop v-if="isActive" owner-type="campaign" owner-ref="default" label="Default table image" />
        <p v-else class="section-desc">The default table image can be set while this campaign is the active one.</p>
      </section>

      <div class="actions">
        <button class="btn-save" :disabled="!hasChanges || saving" @click="save">
          <Save :size="14" />
          {{ saving ? 'Saving...' : 'Save Changes' }}
        </button>
        <button class="btn-reset" :disabled="!hasChanges" @click="resetForm">
          <RotateCcw :size="14" />
          Reset
        </button>
      </div>
      <p v-if="error" class="error">{{ error }}</p>
      <p v-if="saved" class="success">Changes saved.</p>
    </template>
  </div>
</template>

<style scoped>
.campaign-detail { padding: 32px; max-width: 720px; }
.back-link {
  display: inline-flex; align-items: center;
  color: var(--text-muted); text-decoration: none;
  transition: color var(--transition-fast);
}
.back-link:hover { color: var(--accent); }
.topbar-h1 { font-family: var(--font-display); font-size: 20px; font-weight: 400; color: var(--accent); margin: 0; }
.detail-section {
  margin-bottom: 24px; background: var(--bg-secondary); border: 1px solid var(--border);
  border-radius: var(--radius-lg); padding: 24px;
}
h2 { font-family: var(--font-display); font-size: 16px; font-weight: 400; color: var(--accent); margin-bottom: 16px; }
.section-desc { color: var(--text-muted); font-size: 13px; margin-top: -8px; margin-bottom: 16px; }
.field { margin-bottom: 14px; }
.field label {
  display: block; font-size: 12px; font-weight: 600; color: var(--text-secondary);
  margin-bottom: 4px; text-transform: uppercase; letter-spacing: 0.3px;
}
.field input { width: 100%; }
.field-hint { color: var(--text-muted); font-size: 12px; margin-top: 4px; }
.field-inline { display: flex; align-items: center; gap: 12px; }
.field-inline label { margin-bottom: 0; min-width: 100px; flex-shrink: 0; }
.field-inline input { flex: 1; }
.readonly-value { color: var(--text-muted); font-size: 13px; }
.entity-paths { display: flex; flex-direction: column; gap: 8px; }
.actions { display: flex; gap: 8px; margin-top: 8px; }
.btn-save {
  display: inline-flex; align-items: center; gap: 6px;
  background: var(--accent-bg); border-color: var(--accent-border); color: var(--accent);
  font-weight: 500; padding: 8px 18px; transition: border-color var(--transition-fast);
}
.btn-save:hover:not(:disabled) { border-color: var(--accent); }
.btn-save:disabled { opacity: 0.5; cursor: default; }
.btn-reset {
  display: inline-flex; align-items: center; gap: 6px;
  background: none; border: 1px solid var(--border); color: var(--text-muted);
  padding: 8px 18px; transition: border-color var(--transition-fast), color var(--transition-fast);
}
.btn-reset:hover:not(:disabled) { border-color: var(--border-hover); color: var(--text-secondary); }
.btn-reset:disabled { opacity: 0.5; cursor: default; }
.error { color: var(--red); font-size: 13px; margin-top: 8px; }
.success { color: var(--accent); font-size: 13px; margin-top: 8px; }
.empty { color: var(--text-muted); font-size: 13px; font-style: italic; }
</style>
