<script setup lang="ts">
import { Plus } from '@lucide/vue'

const api = useApi()

const { request: campaignRegistry, refresh: refreshRegistry } = useCampaignRegistry()
const { data: registry, error: registryError } = await campaignRegistry
const settings = computed(() => registry.value.settings)
const campaigns = computed(() => registry.value.campaigns)
const stats = computed(() => [
  `${campaigns.value?.length ?? 0} campaign${campaigns.value?.length === 1 ? '' : 's'}`,
  settings.value?.vault_path ? 'vault connected' : 'no vault set',
].join(' · '))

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
  <div class="ui-page settings-page">
    <PageHero eyebrow="DM Tools" title="Settings" :stats="stats" />

    <div class="ui-two-col">
      <section>
        <h2 class="ui-section-heading">Campaigns <span class="ui-section-meta">Each campaign is a sub-folder of your vault</span></h2>
        <p v-if="campaignError || registryError" class="ui-error" role="alert">{{ campaignError || registryError?.message }}</p>
        <p v-if="!settings?.vault_path" class="ui-help">Set your vault path first, then create a campaign here.</p>

        <template v-else>
          <ul class="ui-list">
            <li
              v-for="c in campaigns"
              :key="c.id"
              class="ui-row campaign-card"
              :class="{ active: String(c.id) === settings?.active_campaign_id }"
            >
              <div class="campaign-text">
                <NuxtLink :to="`/campaigns/${c.id}`" class="ui-row-title campaign-name">{{ c.name }}</NuxtLink>
                <span class="ui-row-meta">{{ c.vaultSubPath }}/</span>
              </div>
              <div class="ui-row-actions">
                <span v-if="String(c.id) === settings?.active_campaign_id" class="ui-chip ui-chip-accent">Active</span>
                <button v-else type="button" class="ui-text-btn btn-activate" :disabled="campaignPending" @click="activateCampaign(c.id)">Activate</button>
                <NuxtLink :to="`/campaigns/${c.id}`" class="ui-text-btn">Edit</NuxtLink>
                <button type="button" class="ui-text-btn danger btn-delete" :disabled="campaignPending" @click="deleteCampaign(c.id)">Delete</button>
              </div>
            </li>
          </ul>
          <p v-if="!campaigns?.length" class="ui-help empty">No campaigns yet. Name your first one below.</p>

          <div class="ui-field-row new-campaign create-form">
            <input v-model="newCampaignName" class="ui-underline-input" placeholder="Name a new campaign" aria-label="New campaign name" @keydown.enter="createCampaign" />
            <button type="button" class="ui-btn-outline" :disabled="campaignPending" @click="createCampaign"><Plus :size="14" /> Create</button>
          </div>
        </template>
      </section>

      <aside class="ui-rail">
        <form class="ui-field" @submit.prevent="saveVaultPath">
          <label for="vault-path" class="ui-label ui-label-accent">Obsidian vault</label>
          <input id="vault-path" v-model="vaultPath" class="ui-underline-input" placeholder="/Users/you/Documents/vault" />
          <p class="ui-help">Absolute path to the vault on disk. Campaigns live in folders inside it.</p>
          <div class="vault-actions">
            <button type="submit" class="ui-btn-outline">Save path</button>
            <p v-if="vaultError" class="ui-error">{{ vaultError }}</p>
            <p v-else-if="vaultSaved" class="ui-success">Saved.</p>
          </div>
        </form>
      </aside>
    </div>
  </div>
</template>

<style scoped>
/* settings-only pieces; shared looks live in assets/css/ui.css */
.campaign-text { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; min-width: 0; }
.empty { padding: 14px 8px; }
.new-campaign { margin-top: 18px; }
.vault-actions { display: flex; align-items: center; gap: 12px; margin-top: 4px; }
</style>
