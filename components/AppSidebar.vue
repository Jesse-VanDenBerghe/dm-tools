<script setup lang="ts">
import {
  LayoutDashboard, BookOpen, Users, MapPin, Shield, Sword, ScrollText,
  Settings, ChevronLeft, ChevronRight, ChevronUp, ChevronDown, Plus,
  Clapperboard, Swords, Trees, NotebookPen,
} from '@lucide/vue'
import type { FunctionalComponent } from 'vue'

const api = useApi()
const collapsed = useState('sidebarCollapsed', () => false)
const worldOpen = useState('sidebarWorldOpen', () => true)

const { request: campaignRegistry, refresh: refreshRegistry } = useCampaignRegistry()
const { data: registry, error: registryError } = await campaignRegistry
const campaigns = computed(() => registry.value.campaigns)
const settings = computed(() => registry.value.settings)

const activeCampaign = computed(() => {
  const id = settings.value?.active_campaign_id
  if (!id) return null
  return campaigns.value?.find(c => String(c.id) === id) ?? null
})

const switcherOpen = ref(false)
const switchingCampaign = ref(false)
const campaignError = ref('')

async function switchCampaign(id: number) {
  if (switchingCampaign.value || id === activeCampaign.value?.id) return
  switchingCampaign.value = true
  campaignError.value = ''
  try {
    await api.post(`/api/campaigns/${id}/activate`, {})
    await refreshRegistry()
    switcherOpen.value = false
    reloadNuxtApp({ force: true })
  } catch (cause) {
    campaignError.value = cause instanceof Error ? cause.message : 'Could not switch campaigns.'
  } finally {
    switchingCampaign.value = false
  }
}

const topNavItems: Array<{ label: string; to: string; icon: FunctionalComponent }> = [
  { label: 'Dashboard', to: '/', icon: LayoutDashboard },
  { label: 'Sessions', to: '/sessions', icon: BookOpen },
  { label: 'Scenes', to: '/world/scene', icon: Clapperboard },
  { label: 'Stat blocks', to: '/world/adversary', icon: Swords },
  { label: 'Environments', to: '/world/environment', icon: Trees },
  { label: 'GM notes', to: '/world/gmnote', icon: NotebookPen },
]

const worldNavItems: Array<{ label: string; to: string; icon: FunctionalComponent }> = [
  { label: 'NPCs', to: '/world/npc', icon: Users },
  { label: 'Locations', to: '/world/location', icon: MapPin },
  { label: 'Factions', to: '/world/faction', icon: Shield },
  { label: 'Items', to: '/world/item', icon: Sword },
  { label: 'Lore', to: '/world/lore', icon: ScrollText },
]

const { images: pcTokens } = useTokenImages('pc_token')
const { data: partyPcs, refresh: refreshParty } = await useAsyncData('sidebar-party', () =>
  api.get<Array<{ data: Record<string, unknown>; slug: string }>>('/api/vault/entities?type=pc'),
  { default: () => [] }
)

const route = useRoute()
const worldActive = computed(() => worldNavItems.some(i => route.path.startsWith(i.to)))
const addPcPath = computed(() => /^\/sessions\/\d+\/(prep|run)\/?$/.test(route.path)
  ? `/world/pc/new?returnTo=${encodeURIComponent(route.fullPath)}`
  : '/world/pc/new')

watch(() => route.fullPath, () => refreshParty())
watch(() => settings.value.active_campaign_id, (id) => {
  if (id) refreshParty()
  else partyPcs.value = []
})
</script>

<template>
  <nav class="sidebar" :class="{ collapsed }">
    <div class="sidebar-header">
      <div v-if="!collapsed" class="brand">
        <span class="brand-eyebrow">DM Tools</span>
        <button class="campaign-btn" :disabled="switchingCampaign" :aria-expanded="switcherOpen" @click="switcherOpen = !switcherOpen">
          <span class="campaign-name">{{ activeCampaign?.name ?? (campaigns.length ? 'Select campaign' : 'No campaigns') }}</span>
          <component :is="switcherOpen ? ChevronUp : ChevronDown" :size="12" class="caret" />
        </button>
      </div>
      <button class="sidebar-toggle" :aria-label="collapsed ? 'Expand sidebar' : 'Collapse sidebar'" @click="collapsed = !collapsed">
        <component :is="collapsed ? ChevronRight : ChevronLeft" :size="14" />
      </button>
    </div>

    <div v-if="!collapsed" class="campaign-switcher">
      <div v-if="switcherOpen" class="campaign-dropdown">
        <button
          v-for="c in campaigns"
          :key="c.id"
          class="campaign-option"
          :class="{ current: c.id === activeCampaign?.id }"
          :disabled="switchingCampaign || c.id === activeCampaign?.id"
          :aria-current="c.id === activeCampaign?.id ? 'true' : undefined"
          @click="switchCampaign(c.id)"
        >
          {{ c.name }}
        </button>
        <NuxtLink to="/settings" class="campaign-option settings-link" @click="switcherOpen = false">
          Settings
        </NuxtLink>
      </div>
      <p v-if="campaignError || registryError" class="campaign-error" role="alert">{{ campaignError || registryError?.message }}</p>
    </div>

    <div class="sidebar-nav">
      <NuxtLink
        v-for="item in topNavItems"
        :key="item.to"
        :to="item.to"
        class="sidebar-item"
      >
        <component :is="item.icon" :size="16" class="sidebar-icon" />
        <span v-if="!collapsed" class="sidebar-label">{{ item.label }}</span>
      </NuxtLink>

      <!-- Party section -->
      <template v-if="!collapsed">
        <div class="sidebar-section-label ui-label ui-label-accent">
          Party
          <NuxtLink :to="addPcPath" class="section-new-btn"><Plus :size="10" /> Add PC</NuxtLink>
        </div>
        <NuxtLink
          v-for="pc in partyPcs"
          :key="pc.slug"
          :to="`/world/pc/${pc.slug}`"
          class="ui-art-row mini sidebar-pc"
          active-class="active"
        >
          <ArtStrip :image="pcTokens[pc.slug]" entity-type="pc" />
          <span class="ui-art-text">
            <span class="ui-art-name">{{ pc.data.name ?? pc.slug }}</span>
            <span v-if="pc.data.class" class="ui-art-aside">{{ pc.data.class }}</span>
          </span>
        </NuxtLink>
      </template>

      <template v-if="!collapsed">
        <button
          class="sidebar-section-label ui-label ui-label-accent sidebar-group-header"
          :class="{ active: worldActive }"
          :aria-expanded="worldOpen"
          @click="worldOpen = !worldOpen"
        >
          World
          <component :is="worldOpen ? ChevronDown : ChevronRight" :size="11" class="group-caret" />
        </button>
        <div v-if="worldOpen" class="sidebar-group-items">
          <NuxtLink
            v-for="item in worldNavItems"
            :key="item.to"
            :to="item.to"
            class="sidebar-item"
          >
            <component :is="item.icon" :size="16" class="sidebar-icon" />
            <span class="sidebar-label">{{ item.label }}</span>
          </NuxtLink>
        </div>
      </template>

      <template v-else>
        <NuxtLink
          v-for="item in worldNavItems"
          :key="item.to"
          :to="item.to"
          class="sidebar-item"
        >
          <component :is="item.icon" :size="16" class="sidebar-icon" />
        </NuxtLink>
      </template>
    </div>

    <div class="sidebar-footer">
      <NuxtLink to="/settings" class="sidebar-item">
        <Settings :size="16" class="sidebar-icon" />
        <span v-if="!collapsed" class="sidebar-label">Settings</span>
      </NuxtLink>
    </div>
  </nav>
</template>

<style scoped>
.sidebar {
  width: 200px;
  background: var(--bg-sidebar);
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  transition: width var(--transition-base);
  overflow: hidden;
  position: relative;
}
.sidebar::after {
  content: ''; position: absolute; top: 0; right: 0; bottom: 0; width: 1px; pointer-events: none;
  background: linear-gradient(180deg, rgba(208, 152, 92, 0.35), rgba(208, 152, 92, 0.08) 70%, transparent);
}
.sidebar.collapsed { width: 48px; }

/* gradient hairline used under the header and above the footer, like the page dividers */
.sidebar-header::after, .sidebar-footer::before {
  content: ''; position: absolute; left: 14px; right: 14px; height: 1px;
  background: linear-gradient(90deg, var(--accent-border), transparent 80%);
}

/* header: app name as eyebrow, campaign as the title, like the page heroes */
.sidebar-header { position: relative; display: flex; align-items: flex-start; justify-content: space-between; gap: 6px; padding: 18px 10px 14px 14px; }
.sidebar-header::after { bottom: 0; }
.collapsed .sidebar-header { padding: 18px 0 14px; justify-content: center; }
.brand { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.brand-eyebrow { font-size: 10px; letter-spacing: 2px; text-transform: uppercase; color: var(--accent); }
.campaign-btn {
  display: flex; align-items: baseline; gap: 6px; padding: 0; min-width: 0;
  background: none; border: none; border-radius: 0; cursor: pointer; text-align: left;
  color: var(--text-primary); font-family: var(--font-display); font-size: 19px; font-weight: 400; line-height: 1.2;
  transition: color var(--transition-fast);
}
.campaign-btn:hover { color: var(--accent); }
.campaign-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.caret { flex-shrink: 0; color: var(--text-muted); transition: color var(--transition-fast); }
.campaign-btn:hover .caret { color: var(--accent); }
.sidebar-toggle {
  flex-shrink: 0; display: flex; align-items: center; padding: 4px; margin-top: -2px;
  background: none; border: none; color: var(--text-muted); cursor: pointer; transition: color var(--transition-fast);
}
.sidebar-toggle:hover { color: var(--accent); }

.campaign-switcher { position: relative; padding: 0 14px; }
.campaign-dropdown {
  position: absolute; left: 14px; right: 14px; top: 0; z-index: 100; margin-top: 4px; overflow: hidden;
  background: var(--bg-secondary); border: 1px solid var(--border); border-radius: var(--radius-md); box-shadow: var(--shadow-md);
}
.campaign-option {
  display: block; width: 100%; padding: 8px 12px; background: none; border: none; text-align: left; cursor: pointer;
  color: var(--text-secondary); font-family: var(--font-display); font-size: 14px; text-decoration: none;
  transition: background var(--transition-fast), color var(--transition-fast);
}
.campaign-option:hover { background: var(--accent-bg); color: var(--text-primary); text-decoration: none; }
.campaign-option.current { color: var(--accent); }
.campaign-btn:disabled, .campaign-option:disabled { cursor: default; }
.campaign-error { margin: 8px 0 0; color: var(--red); font-size: 11px; }
.settings-link { border-top: 1px solid var(--border); color: var(--text-muted); font-family: var(--font-body); font-size: 12px; }

.sidebar-nav { display: flex; flex-direction: column; flex: 1; gap: 1px; padding: 10px 0; overflow-y: auto; }
.sidebar-footer { position: relative; padding: 8px 0; }
.sidebar-footer::before { top: 0; }

/* items: open rows, active gets a copper edge and a fading wash instead of a filled box */
.sidebar-item {
  position: relative; display: flex; align-items: center; gap: 10px; padding: 8px 14px;
  color: var(--text-secondary); font-size: 13px; text-decoration: none;
  transition: background var(--transition-fast), color var(--transition-fast);
}
.sidebar-item:hover { color: var(--text-primary); background: linear-gradient(90deg, var(--accent-bg), transparent 60%); text-decoration: none; }
.sidebar-item.router-link-active {
  color: var(--accent);
  background: linear-gradient(90deg, var(--accent-bg), transparent 85%);
  box-shadow: inset 2px 0 0 var(--accent);
}
.collapsed .sidebar-item { justify-content: center; padding: 9px 0; }
.sidebar-icon { width: 20px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; opacity: 0.85; }
.sidebar-item:hover .sidebar-icon, .sidebar-item.router-link-active .sidebar-icon { opacity: 1; }

/* section labels: text style from .ui-label (assets/css/ui.css), spacing here */
.sidebar-section-label {
  display: flex; align-items: center; gap: 6px; padding: 16px 14px 6px;
}
.sidebar-group-header { width: 100%; background: none; border: none; cursor: pointer; text-align: left; font-family: inherit; }
.sidebar-group-header:hover { color: var(--text-primary); }
.group-caret { margin-left: auto; color: var(--text-muted); }
.sidebar-group-items { display: flex; flex-direction: column; gap: 1px; }
.section-new-btn {
  margin-left: auto; display: inline-flex; align-items: center; gap: 3px;
  font-size: 10px; letter-spacing: 0.3px; text-transform: none; color: var(--text-muted); text-decoration: none;
  transition: color var(--transition-fast);
}
.section-new-btn:hover { color: var(--accent); text-decoration: none; }

/* party: faded art rows from .ui-art-row.mini (assets/css/ui.css), flush with the sidebar edge */
.sidebar-pc::after { display: none; }
</style>
