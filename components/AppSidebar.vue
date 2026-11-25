<script setup lang="ts">
import {
  LayoutDashboard, BookOpen, Users, MapPin, Shield, Sword, ScrollText,
  Settings, ChevronLeft, ChevronRight, ChevronUp, ChevronDown, Plus,
  Clapperboard, Globe, UserRound, Swords, Trees,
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
  { label: 'Adversaries', to: '/world/adversary', icon: Swords },
  { label: 'Environments', to: '/world/environment', icon: Trees },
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
const runningSessionView = computed(() => /^\/sessions\/\d+\/run\/?$/.test(route.path))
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
      <span v-if="!collapsed" class="sidebar-title">DM Tools</span>
      <button class="sidebar-toggle" @click="collapsed = !collapsed">
        <component :is="collapsed ? ChevronRight : ChevronLeft" :size="14" />
      </button>
    </div>

    <div v-if="!collapsed" class="campaign-switcher">
      <button class="campaign-btn" :disabled="switchingCampaign" :aria-expanded="switcherOpen" @click="switcherOpen = !switcherOpen">
        {{ activeCampaign?.name ?? (campaigns.length ? 'Select campaign' : 'No campaigns') }}
        <component :is="switcherOpen ? ChevronUp : ChevronDown" :size="12" class="caret" />
      </button>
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
        <div class="sidebar-section-label">
          Party
          <NuxtLink :to="addPcPath" class="section-new-btn">Add PC</NuxtLink>
        </div>
        <template v-if="!runningSessionView">
          <NuxtLink
            v-for="pc in partyPcs"
            :key="pc.slug"
            :to="`/world/pc/${pc.slug}`"
            class="sidebar-item sidebar-item--nested"
          >
            <TokenAvatar :image="pcTokens[pc.slug]" :size="20" side="pc">
              <UserRound :size="16" class="sidebar-icon" :style="{ color: 'var(--entity-pc)' }" />
            </TokenAvatar>
            <span class="sidebar-label">
              {{ pc.data.name ?? pc.slug }}
              <span v-if="pc.data.class" class="pc-class">{{ pc.data.class }}</span>
            </span>
          </NuxtLink>
        </template>
      </template>

      <template v-if="!collapsed">
        <button
          class="sidebar-group-header"
          :class="{ active: worldActive }"
          @click="worldOpen = !worldOpen"
        >
          <Globe :size="16" class="sidebar-icon" />
          <span class="sidebar-label">World</span>
          <component :is="worldOpen ? ChevronDown : ChevronRight" :size="12" class="group-caret" />
        </button>
        <div v-if="worldOpen" class="sidebar-group-items">
          <NuxtLink
            v-for="item in worldNavItems"
            :key="item.to"
            :to="item.to"
            class="sidebar-item sidebar-item--nested"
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
  border-right: none;
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  transition: width var(--transition-base);
  overflow: hidden;
  position: relative;
}
.sidebar::after {
  content: '';
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  width: 1px;
  background: linear-gradient(180deg, rgba(208, 152, 92, 0.35), rgba(208, 152, 92, 0.08) 70%, transparent);
  pointer-events: none;
}
.sidebar.collapsed { width: 48px; }
.sidebar-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 18px 14px 14px;
  position: relative;
}
.sidebar-header::after {
  content: '';
  position: absolute;
  bottom: 0;
  left: 14px;
  right: 14px;
  height: 1px;
  background: linear-gradient(90deg, rgba(208, 152, 92, 0.3), transparent 80%);
}
.sidebar-title {
  font-family: var(--font-display);
  font-weight: 400;
  color: var(--accent);
  font-size: 16px;
  letter-spacing: 0.5px;
}
.sidebar-toggle {
  background: none; border: none; color: var(--text-muted); padding: 4px;
  cursor: pointer; display: flex; align-items: center;
  border-radius: var(--radius-sm); transition: color var(--transition-fast), background var(--transition-fast);
}
.sidebar-toggle:hover { color: var(--text-secondary); background: var(--bg-tertiary); }
.campaign-switcher { padding: 12px 14px; position: relative; }
.campaign-switcher::after {
  content: '';
  position: absolute;
  bottom: 0;
  left: 14px;
  right: 14px;
  height: 1px;
  background: linear-gradient(90deg, rgba(208, 152, 92, 0.2), transparent 70%);
}
.campaign-btn {
  width: 100%; display: flex; justify-content: space-between; align-items: center;
  background: none; border: none; border-radius: 0;
  color: var(--text-primary); padding: 0; font-size: 12px; font-weight: 500; cursor: pointer;
  font-family: var(--font-display); letter-spacing: 0.3px;
  transition: color var(--transition-fast);
}
.campaign-btn:hover { color: var(--accent); border-color: transparent; }
.caret { color: var(--text-muted); font-size: 10px; transition: color var(--transition-fast); }
.campaign-btn:hover .caret { color: var(--accent); }
.campaign-dropdown {
  position: absolute; left: 14px; right: 14px; top: 100%; z-index: 100;
  background: var(--bg-tertiary); border: 1px solid var(--border); border-radius: var(--radius-md);
  margin-top: 6px; overflow: hidden; box-shadow: var(--shadow-md);
}
.campaign-option {
  display: block; width: 100%; padding: 8px 10px; font-size: 12px;
  color: var(--text-secondary); background: none; border: none; text-align: left; cursor: pointer;
  text-decoration: none; transition: background var(--transition-fast), color var(--transition-fast);
}
.campaign-option:hover { background: var(--bg-secondary); color: var(--text-primary); }
.campaign-option.current { color: var(--accent); font-weight: 600; }
.campaign-btn:disabled, .campaign-option:disabled { cursor: default; }
.campaign-error { margin-top: 8px; color: var(--red); font-size: 11px; }
.settings-link { border-top: 1px solid var(--border); color: var(--text-muted); }
.sidebar-nav { display: flex; flex-direction: column; padding: 12px 0; flex: 1; gap: 2px; }
.sidebar-footer {
  position: relative;
  padding: 8px 0;
}
.sidebar-footer::before {
  content: '';
  position: absolute;
  top: 0;
  left: 14px;
  right: 14px;
  height: 1px;
  background: linear-gradient(90deg, rgba(208, 152, 92, 0.2), transparent 70%);
}
.sidebar-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  color: var(--text-secondary);
  font-size: 13px;
  text-decoration: none;
  transition: background var(--transition-fast), color var(--transition-fast);
  border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
  margin-right: 8px;
}
.sidebar-item:hover { background: var(--bg-tertiary); color: var(--text-primary); text-decoration: none; }
.sidebar-item.router-link-active {
  color: var(--accent);
  background: var(--accent-bg);
}
.sidebar-icon { width: 20px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; }
.sidebar-item.router-link-active .sidebar-icon { opacity: 1; }
.sidebar-group-header {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  padding-right: 10px;
  color: var(--text-secondary);
  font-size: 13px;
  background: none;
  border: none;
  width: 100%;
  cursor: pointer;
  border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
  margin-right: 8px;
  transition: background var(--transition-fast), color var(--transition-fast);
  text-align: left;
}
.sidebar-group-header:hover { background: var(--bg-tertiary); color: var(--text-primary); }
.sidebar-group-header.active { color: var(--accent); }
.group-caret { margin-left: auto; color: var(--text-muted); flex-shrink: 0; }
.sidebar-group-header:hover .group-caret { color: var(--text-secondary); }
.sidebar-group-items { display: flex; flex-direction: column; gap: 2px; }
.sidebar-item--nested { padding-left: 28px; }
.sidebar-section-label {
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: 1px;
  color: var(--accent);
  padding: 10px 14px 2px;
  font-weight: 600;
  display: flex;
  align-items: center;
}
.section-new-btn {
  color: var(--text-muted);
  font-size: 9px;
  text-decoration: none;
  margin-left: auto;
  padding: 0 4px;
  line-height: 1;
  text-transform: none;
  letter-spacing: 0;
  transition: color var(--transition-fast);
}
.section-new-btn:hover { color: var(--accent); text-decoration: none; }
.pc-class {
  color: var(--text-muted);
  font-size: 11px;
  margin-left: 4px;
}
</style>
