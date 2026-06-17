<script setup lang="ts">
const api = useApi()

const { data: settings, refresh: refreshSettings } = await useAsyncData('settings', () =>
  api.get<{ vault_path?: string; active_campaign_id?: string }>('/api/settings')
)

const { data: campaigns, refresh: refreshCampaigns } = await useAsyncData('campaigns', () =>
  api.get<Array<{ id: number; name: string; slug: string; vaultSubPath: string }>>('/api/campaigns')
)

const vaultPath = ref(settings.value?.vault_path ?? '')
const vaultError = ref('')
const vaultSaved = ref(false)

async function saveVaultPath() {
  vaultError.value = ''
  vaultSaved.value = false
  try {
    await api.put('/api/settings', { key: 'vault_path', value: vaultPath.value })
    vaultSaved.value = true
    refreshSettings()
  } catch (e: unknown) {
    const err = e as { data?: { statusMessage?: string } }
    vaultError.value = err.data?.statusMessage ?? 'Failed to save'
  }
}

const newCampaignName = ref('')

async function createCampaign() {
  const name = newCampaignName.value.trim()
  if (!name) return
  await api.post('/api/campaigns', { name })
  newCampaignName.value = ''
  refreshCampaigns()
  refreshSettings()
}

async function activateCampaign(id: number) {
  await api.post(`/api/campaigns/${id}/activate`, {})
  refreshSettings()
}

const editingPath = ref<number | null>(null)
const editPathValue = ref('')

function startEditPath(campaign: { id: number; vaultSubPath: string }) {
  editingPath.value = campaign.id
  editPathValue.value = campaign.vaultSubPath
}

async function saveSubPath(id: number) {
  const value = editPathValue.value.trim()
  if (!value) return
  await api.put(`/api/campaigns/${id}`, { vaultSubPath: value })
  editingPath.value = null
  refreshCampaigns()
}

async function deleteCampaign(id: number) {
  await api.del(`/api/campaigns/${id}`)
  refreshCampaigns()
  refreshSettings()
}
</script>

<template>
  <div class="settings-page">
    <h1>Settings</h1>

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
          <button @click="createCampaign">Create</button>
        </div>

        <div class="campaign-list">
          <div
            v-for="c in campaigns"
            :key="c.id"
            class="campaign-card"
            :class="{ active: String(c.id) === settings?.active_campaign_id }"
          >
            <div class="campaign-info">
              <span class="campaign-name">{{ c.name }}</span>
              <div v-if="editingPath === c.id" class="path-edit">
                <input
                  v-model="editPathValue"
                  class="path-input"
                  @keydown.enter="saveSubPath(c.id)"
                  @keydown.escape="editingPath = null"
                />
                <button class="btn-save-path" @click="saveSubPath(c.id)">Save</button>
                <button class="btn-cancel-path" @click="editingPath = null">Cancel</button>
              </div>
              <span v-else class="campaign-path" @click="startEditPath(c)">{{ c.vaultSubPath }}/ (edit)</span>
            </div>
            <div class="campaign-actions">
              <button
                v-if="String(c.id) !== settings?.active_campaign_id"
                class="btn-activate"
                @click="activateCampaign(c.id)"
              >
                Activate
              </button>
              <span v-else class="active-badge">Active</span>
              <button class="btn-delete" @click="deleteCampaign(c.id)">Delete</button>
            </div>
          </div>
          <p v-if="!campaigns?.length" class="empty">No campaigns yet.</p>
        </div>
      </template>
    </section>
  </div>
</template>

<style scoped>
.settings-page { padding: 32px; max-width: 720px; }
h1 { font-size: 22px; font-weight: 700; margin-bottom: 32px; color: var(--accent); }
.settings-section {
  margin-bottom: 28px; background: var(--bg-secondary); border: 1px solid var(--border);
  border-radius: var(--radius-lg); padding: 24px;
}
h2 { font-size: 15px; font-weight: 600; margin-bottom: 4px; }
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
.campaign-name { font-weight: 600; color: var(--text-primary); }
.campaign-path { color: var(--text-muted); font-size: 12px; margin-left: 8px; cursor: pointer; transition: color var(--transition-fast); }
.campaign-path:hover { color: var(--accent); }
.path-edit { display: flex; gap: 4px; align-items: center; margin-left: 8px; margin-top: 4px; }
.path-input { font-size: 12px; padding: 4px 8px; width: 200px; }
.btn-save-path { font-size: 11px; padding: 3px 10px; background: var(--accent-bg); border-color: var(--accent-border); color: var(--accent); }
.btn-cancel-path { font-size: 11px; padding: 3px 10px; background: none; border: 1px solid var(--border); color: var(--text-muted); }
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
  background: var(--red-bg); border-color: #3a2828; color: var(--red);
  padding: 5px 14px; font-size: 12px;
  transition: border-color var(--transition-fast);
}
.btn-delete:hover { border-color: var(--red); }
.empty { color: var(--text-muted); font-size: 13px; }
</style>
