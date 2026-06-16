<script setup lang="ts">
const collapsed = useState('sidebarCollapsed', () => false)

const navItems = [
  { label: 'Dashboard', to: '/', icon: '~' },
  { label: 'Sessions', to: '/sessions', icon: '#' },
  { label: 'NPCs', to: '/world/npc', icon: '&' },
  { label: 'Locations', to: '/world/location', icon: '@' },
  { label: 'Factions', to: '/world/faction', icon: '%' },
  { label: 'Items', to: '/world/item', icon: '*' },
  { label: 'Lore', to: '/world/lore', icon: '?' },
]
</script>

<template>
  <nav class="sidebar" :class="{ collapsed }">
    <div class="sidebar-header">
      <span v-if="!collapsed" class="sidebar-title">DM Tools</span>
      <button class="sidebar-toggle" @click="collapsed = !collapsed">
        {{ collapsed ? '>' : '<' }}
      </button>
    </div>
    <div class="sidebar-nav">
      <NuxtLink
        v-for="item in navItems"
        :key="item.to"
        :to="item.to"
        class="sidebar-item"
      >
        <span class="sidebar-icon">{{ item.icon }}</span>
        <span v-if="!collapsed" class="sidebar-label">{{ item.label }}</span>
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
.sidebar-toggle { background: none; border: none; color: var(--text-muted); padding: 4px; font-size: 12px; }
.sidebar-nav { display: flex; flex-direction: column; padding: 8px 0; }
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
.sidebar-icon { width: 20px; text-align: center; flex-shrink: 0; }
</style>
