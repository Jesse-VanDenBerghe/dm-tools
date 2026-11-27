<script setup lang="ts">
import { ArrowLeft, Save } from '@lucide/vue'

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
  gmnote: 'GM notes',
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
  <div class="ui-page campaign-detail">
    <Teleport to="#page-title">
      <NuxtLink to="/settings" class="back-link" aria-label="Back to settings"><ArrowLeft :size="14" /></NuxtLink>
    </Teleport>

    <p v-if="!campaign" class="ui-help">Campaign not found.</p>

    <template v-else>
      <PageHero :eyebrow="`Settings · Campaign${isActive ? ' · Active' : ''}`">
        <template #title>
          <input v-model="name" class="ui-title-input" placeholder="Campaign name" aria-label="Campaign name" />
        </template>
        <template #action>
          <div class="hero-actions">
            <button type="button" class="ui-text-btn" :disabled="!hasChanges" @click="resetForm">Reset</button>
            <button type="button" class="ui-btn-outline btn-save" :disabled="!hasChanges || saving" @click="save">
              <Save :size="14" /> {{ saving ? 'Saving…' : 'Save changes' }}
            </button>
          </div>
        </template>
        <p v-if="error" class="ui-error status">{{ error }}</p>
        <p v-else-if="saved" class="ui-success status">Changes saved.</p>
      </PageHero>

      <div class="ui-two-col">
        <div>
          <h2 class="ui-section-heading">Where it lives</h2>
          <div class="ui-field">
            <label for="vault-sub-path" class="ui-label">Vault folder</label>
            <input id="vault-sub-path" v-model="vaultSubPath" class="ui-underline-input" placeholder="e.g. my-campaign" />
            <p class="ui-help">Folder inside your Obsidian vault for this campaign's files.</p>
          </div>

          <h2 class="ui-section-heading">Entity folders <span class="ui-section-meta">Relative to the vault folder</span></h2>
          <div class="path-grid">
            <div v-for="(path, type) in entityPaths" :key="type" class="ui-field">
              <label :for="`path-${type}`" class="ui-label">{{ ENTITY_LABELS[type as string] ?? type }}</label>
              <input :id="`path-${type}`" v-model="entityPaths[type as string]" class="ui-underline-input" />
            </div>
          </div>

          <h2 class="ui-section-heading">Table image</h2>
          <TableImageDrop v-if="isActive" owner-type="campaign" owner-ref="default" label="Default table image" />
          <p v-else class="ui-help">You can set the default table image while this campaign is the active one.</p>
        </div>

        <aside class="ui-rail">
          <dl class="ui-facts">
            <div><dt>Status</dt><dd>{{ isActive ? 'Active campaign' : 'Not active' }}</dd></div>
            <div><dt>Slug</dt><dd>{{ campaign.slug }}</dd></div>
            <div><dt>Created</dt><dd>{{ new Date(campaign.createdAt).toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' }) }}</dd></div>
          </dl>
        </aside>
      </div>
    </template>
  </div>
</template>

<style scoped>
/* campaign-settings-only pieces; shared looks live in assets/css/ui.css */
.back-link {
  position: absolute; left: 20px; top: 50%; transform: translateY(-50%);
  display: inline-flex; align-items: center; color: var(--accent); text-decoration: none;
}
.back-link:hover { opacity: 0.7; text-decoration: none; }
.hero-actions { display: flex; align-items: center; gap: 16px; }
.status { margin-top: 10px; }
.path-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 18px 28px; }
</style>
