<script setup lang="ts">
import {
  LayoutDashboard, BookOpen, Users, MapPin, Shield, Sword, ScrollText,
  Settings, ChevronLeft, ChevronRight, ChevronUp, ChevronDown, Plus,
  Clapperboard,
} from '@lucide/vue'
import type { FunctionalComponent } from 'vue'

const api = useApi()
const collapsed = useState('sidebarCollapsed', () => false)

const { data: campaigns } = await useAsyncData('sidebar-campaigns', () =>
  api.get<Array<{ id: number; name: string; slug: string }>>('/api/campaigns'),
  { default: () => [] }
)

const { data: settings, refresh: refreshSettings } = await useAsyncData('sidebar-settings', () =>
  api.get<{ active_campaign_id?: string }>('/api/settings'),
  { default: () => ({}) }
)

const activeCampaign = computed(() => {
  const id = settings.value?.active_campaign_id
  if (!id) return null
  return campaigns.value?.find(c => String(c.id) === id) ?? null
})

const switcherOpen = ref(false)

async function switchCampaign(id: number) {
  await api.post(`/api/campaigns/${id}/activate`, {})
  switcherOpen.value = false
  await refreshSettings()
  reloadNuxtApp()
}

const navItems: Array<{ label: string; to: string; icon: FunctionalComponent }> = [
  { label: 'Dashboard', to: '/', icon: LayoutDashboard },
  { label: 'Sessions', to: '/sessions', icon: BookOpen },
  { label: 'Scenes', to: '/world/scene', icon: Clapperboard },
  { label: 'NPCs', to: '/world/npc', icon: Users },
  { label: 'Locations', to: '/world/location', icon: MapPin },
  { label: 'Factions', to: '/world/faction', icon: Shield },
  { label: 'Items', to: '/world/item', icon: Sword },
  { label: 'Lore', to: '/world/lore', icon: ScrollText },
]
</script>

<template>
  <nav class="sidebar" :class="{ collapsed }">
    <div class="sidebar-header">
      <span v-if="!collapsed" class="sidebar-title">DM Tools</span>
      <button class="sidebar-toggle" @click="collapsed = !collapsed">
        <component :is="collapsed ? ChevronRight : ChevronLeft" :size="14" />
      </button>
    </div>

    <div v-if="!collapsed && activeCampaign" class="campaign-switcher">
      <button class="campaign-btn" @click="switcherOpen = !switcherOpen">
        {{ activeCampaign.name }}
        <component :is="switcherOpen ? ChevronUp : ChevronDown" :size="12" class="caret" />
      </button>
      <div v-if="switcherOpen" class="campaign-dropdown">
        <button
          v-for="c in campaigns"
          :key="c.id"
          class="campaign-option"
          :class="{ current: c.id === activeCampaign?.id }"
          @click="switchCampaign(c.id)"
        >
          {{ c.name }}
        </button>
        <NuxtLink to="/settings" class="campaign-option settings-link" @click="switcherOpen = false">
          Settings
        </NuxtLink>
      </div>
    </div>

    <div class="sidebar-nav">
      <NuxtLink
        v-for="item in navItems"
        :key="item.to"
        :to="item.to"
        class="sidebar-item"
      >
        <component :is="item.icon" :size="16" class="sidebar-icon" />
        <span v-if="!collapsed" class="sidebar-label">{{ item.label }}</span>
      </NuxtLink>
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
  background: var(--bg-secondary);
  border-right: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  transition: width 0.2s;
  overflow: hidden;
}
.sidebar.collapsed { width: 48px; }
.sidebar-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px;
  border-bottom: 1px solid var(--border);
}
.sidebar-title { font-weight: 600; color: var(--accent); font-size: 14px; }
.sidebar-toggle { background: none; border: none; color: var(--text-muted); padding: 4px; cursor: pointer; display: flex; align-items: center; }
.campaign-switcher { padding: 8px 12px; border-bottom: 1px solid var(--border); position: relative; }
.campaign-btn {
  width: 100%; display: flex; justify-content: space-between; align-items: center;
  background: var(--bg-tertiary); border: 1px solid var(--border); border-radius: 6px;
  color: var(--text-primary); padding: 6px 10px; font-size: 12px; font-weight: 600; cursor: pointer;
}
.caret { color: var(--text-muted); font-size: 10px; }
.campaign-dropdown {
  position: absolute; left: 12px; right: 12px; top: 100%; z-index: 100;
  background: var(--bg-tertiary); border: 1px solid var(--border); border-radius: 6px;
  margin-top: 4px; overflow: hidden;
}
.campaign-option {
  display: block; width: 100%; padding: 8px 10px; font-size: 12px;
  color: var(--text-secondary); background: none; border: none; text-align: left; cursor: pointer;
  text-decoration: none;
}
.campaign-option:hover { background: var(--bg-secondary); color: var(--text-primary); }
.campaign-option.current { color: var(--accent); font-weight: 600; }
.settings-link { border-top: 1px solid var(--border); color: var(--text-muted); }
.sidebar-nav { display: flex; flex-direction: column; padding: 8px 0; flex: 1; }
.sidebar-footer { border-top: 1px solid var(--border); padding: 4px 0; }
.sidebar-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
  color: var(--text-secondary);
  font-size: 13px;
  text-decoration: none;
  transition: background 0.1s;
}
.sidebar-item:hover { background: var(--bg-tertiary); color: var(--text-primary); text-decoration: none; }
.sidebar-item.router-link-active {
  color: var(--text-primary);
  background: var(--bg-tertiary);
  border-left: 2px solid var(--accent);
}
.sidebar-icon { width: 20px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; }
</style>
