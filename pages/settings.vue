<script setup lang="ts">
const api = useApi()

const { request: campaignRegistry, refresh: refreshRegistry } = useCampaignRegistry()
const { data: registry, error: registryError } = await campaignRegistry
const settings = computed(() => registry.value.settings)
const campaigns = computed(() => registry.value.campaigns)

const vaultPath = ref(settings.value?.vault_path ?? '')
const vaultError = ref('')
const vaultSaved = ref(false)

async function saveVaultPath() {
  vaultError.value = ''
  vaultSaved.value = false
  try {
    await api.put('/api/settings', { key: 'vault_path', value: vaultPath.value })
    await refreshRegistry()
    vaultSaved.value = true
  } catch (e: unknown) {
    const err = e as { data?: { statusMessage?: string } }
    vaultError.value = err.data?.statusMessage ?? 'Failed to save'
  }
}

const newCampaignName = ref('')
const campaignError = ref('')
const campaignPending = ref(false)

async function updateCampaigns(action: () => Promise<unknown>) {
  if (campaignPending.value) return false
  campaignPending.value = true
  campaignError.value = ''
  try {
    await action()
    await refreshRegistry()
    return true
  } catch (cause) {
    campaignError.value = cause instanceof Error ? cause.message : 'Could not update campaigns.'
    return false
  } finally {
    campaignPending.value = false
  }
}

async function createCampaign() {
  const name = newCampaignName.value.trim()
  if (!name) return
  if (await updateCampaigns(() => api.post('/api/campaigns', { name }))) {
    newCampaignName.value = ''
  }
}

async function activateCampaign(id: number) {
  if (await updateCampaigns(() => api.post(`/api/campaigns/${id}/activate`, {}))) {
    reloadNuxtApp({ force: true })
  }
}

async function deleteCampaign(id: number) {
  await updateCampaigns(() => api.del(`/api/campaigns/${id}`))
}
</script>

<template>
  <div class="settings-page">
    <Teleport to="#page-title">
      <h1 class="topbar-h1">Settings</h1>
    </Teleport>

    <section class="settings-section">
      <h2>Obsidian Vault</h2>
      <p class="section-desc">Absolute path to your Obsidian vault on disk.</p>
      <div class="vault-form">
        <input
          v-model="vaultPath"
          placeholder="/Users/you/Documents/vault"
          @keydown.enter="saveVaultPath"
        />
        <button @click="saveVaultPath">Save</button>
      </div>
      <p v-if="vaultError" class="error">{{ vaultError }}</p>
      <p v-if="vaultSaved" class="success">Vault path saved.</p>
    </section>

    <section class="settings-section">
      <h2>Campaigns</h2>
      <p class="section-desc">Each campaign maps to a sub-folder in your vault.</p>
      <p v-if="campaignError || registryError" class="error" role="alert">{{ campaignError || registryError?.message }}</p>

      <div v-if="!settings?.vault_path" class="hint">
        Set your vault path above before creating campaigns.
      </div>

      <template v-else>
        <div class="create-form">
          <input
            v-model="newCampaignName"
            placeholder="Campaign name"
            @keydown.enter="createCampaign"
          />
          <button :disabled="campaignPending" @click="createCampaign">Create</button>
        </div>

        <div class="campaign-list">
          <div
            v-for="c in campaigns"
            :key="c.id"
            class="campaign-card"
            :class="{ active: String(c.id) === settings?.active_campaign_id }"
          >
            <div class="campaign-info">
              <NuxtLink :to="`/campaigns/${c.id}`" class="campaign-name">{{ c.name }}</NuxtLink>
              <span class="campaign-path">{{ c.vaultSubPath }}/</span>
            </div>
            <div class="campaign-actions">
              <button
                v-if="String(c.id) !== settings?.active_campaign_id"
                class="btn-activate"
                :disabled="campaignPending"
                @click="activateCampaign(c.id)"
              >
                Activate
              </button>
              <span v-else class="active-badge">Active</span>
              <button class="btn-delete" :disabled="campaignPending" @click="deleteCampaign(c.id)">Delete</button>
            </div>
          </div>
          <div v-if="!campaigns?.length" class="empty-state">
            <span>No campaigns yet -- create one above</span>
          </div>
        </div>
      </template>
    </section>
  </div>
</template>

<style scoped>
.settings-page { padding: 32px; max-width: 720px; }
.topbar-h1 { font-family: var(--font-display); font-size: 20px; font-weight: 400; color: var(--accent); margin: 0; }
.settings-section {
  margin-bottom: 28px; background: var(--bg-secondary); border: 1px solid var(--border);
  border-radius: var(--radius-lg); padding: 24px;
}
h2 { font-family: var(--font-display); font-size: 16px; font-weight: 400; color: var(--accent); margin-bottom: 4px; }
.section-desc { color: var(--text-muted); font-size: 13px; margin-bottom: 16px; }
.vault-form, .create-form { display: flex; gap: 8px; margin-bottom: 8px; }
.vault-form input, .create-form input { flex: 1; }
.vault-form button, .create-form button {
  background: var(--accent-bg); border-color: var(--accent-border); color: var(--accent);
  font-weight: 500; padding: 8px 16px;
  transition: border-color var(--transition-fast);
}
.vault-form button:hover, .create-form button:hover { border-color: var(--accent); }
.error { color: var(--red); font-size: 13px; margin-top: 6px; }
.success { color: var(--accent); font-size: 13px; margin-top: 6px; }
.hint { color: var(--text-muted); font-size: 13px; font-style: italic; }
.campaign-list { display: flex; flex-direction: column; gap: 8px; margin-top: 16px; }
.campaign-card {
  display: flex; justify-content: space-between; align-items: center;
  padding: 14px 18px; background: var(--bg-tertiary); border: 1px solid var(--border); border-radius: var(--radius-lg);
  transition: border-color var(--transition-fast);
}
.campaign-card.active { border-color: var(--accent); background: var(--accent-bg); }
.campaign-name {
  font-weight: 600; color: var(--text-primary); text-decoration: none;
  transition: color var(--transition-fast);
}
.campaign-name:hover { color: var(--accent); }
.campaign-path { color: var(--text-muted); font-size: 12px; margin-left: 8px; }
.campaign-actions { display: flex; gap: 8px; align-items: center; }
.btn-activate {
  background: var(--accent-bg); border-color: var(--accent-border); color: var(--accent);
  padding: 5px 14px; font-size: 12px; font-weight: 500;
  transition: border-color var(--transition-fast);
}
.btn-activate:hover { border-color: var(--accent); }
.active-badge {
  color: var(--accent); font-size: 11px; font-weight: 600;
  text-transform: uppercase; letter-spacing: 0.3px;
}
.btn-delete {
  background: var(--red-bg); border-color: var(--red-bg); color: var(--red);
  padding: 5px 14px; font-size: 12px;
  transition: border-color var(--transition-fast);
}
.btn-delete:hover { border-color: var(--red); }
.empty-state {
  display: flex; align-items: center; justify-content: center; gap: 8px;
  padding: 24px; border: 1px dashed var(--border); border-radius: var(--radius-lg);
  color: var(--text-muted); font-size: 13px;
}
</style>
