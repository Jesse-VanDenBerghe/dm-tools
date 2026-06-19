<script setup lang="ts">
import { ArrowLeft, ExternalLink, Trash2 } from '@lucide/vue'

const route = useRoute()
const router = useRouter()
const api = useApi()
const entityType = route.params.type as string
const slug = route.params.slug as string
const entityColor = useEntityColor(entityType)

const { data: entity } = await useAsyncData(`entity-${entityType}-${slug}`, () =>
  api.get<{ data: Record<string, unknown>; body: string; slug: string; obsidianUri?: string }>(`/api/vault/${entityType}/${slug}`)
)

async function confirmDelete() {
  const name = String(entity.value?.data?.name ?? slug)
  if (!confirm(`Delete "${name}"? This will remove the file from your vault.`)) return
  await api.del(`/api/vault/${entityType}/${slug}`)
  router.push(`/world/${entityType}`)
}
</script>

<template>
  <div class="entity-detail">
    <Teleport to="#page-title">
      <NuxtLink :to="`/world/${entityType}`" class="back-link"><ArrowLeft :size="14" /></NuxtLink>
      <span v-if="entity" class="topbar-entity-type" :style="{ color: entityColor.color }">{{ entityType }}</span>
      <h1 v-if="entity" class="topbar-h1">{{ entity.data.name }}</h1>
      <div v-if="entity" class="header-actions">
        <a v-if="entity.obsidianUri" :href="entity.obsidianUri" class="btn-obsidian"><ExternalLink :size="14" /> Open in Obsidian</a>
        <button class="btn-delete" @click="confirmDelete"><Trash2 :size="14" /> Delete</button>
      </div>
    </Teleport>

    <div v-if="entity" class="entity-content">

      <div class="fields">
        <div v-for="(value, key) in entity.data" :key="key" class="field">
          <span class="field-key">{{ key }}</span>
          <span class="field-value"><WikilinkBody :text="String(Array.isArray(value) ? value.join(', ') : value)" /></span>
        </div>
      </div>

      <div v-if="entity.body" class="body-content">
        <WikilinkBody :text="entity.body" />
      </div>

      <div v-if="entity.data.image" class="attachments">
        <div class="attachments-header">Attachments</div>
        <a :href="`/api/vault/${entityType}/${slug}/image/${entity.data.image}`" target="_blank" class="attachment-item">
          <img :src="`/api/vault/${entityType}/${slug}/image/${entity.data.image}`" :alt="String(entity.data.image)" />
          <span class="attachment-name">{{ entity.data.image }}</span>
        </a>
      </div>
    </div>
  </div>
</template>

<style scoped>
.entity-detail { padding: 32px; }
.back-link {
  color: var(--text-muted); display: inline-flex; align-items: center;
  text-decoration: none; transition: color var(--transition-fast);
}
.back-link:hover { color: var(--accent); text-decoration: none; }
.topbar-entity-type { font-size: 10px; text-transform: uppercase; font-weight: 600; letter-spacing: 0.5px; }
.topbar-h1 { font-family: var(--font-display); font-size: 20px; font-weight: 400; margin: 0; flex: 1; }
.btn-obsidian {
  font-size: 12px; color: var(--text-muted); text-decoration: none;
  border: 1px solid var(--border); border-radius: var(--radius-md); padding: 5px 12px;
  display: inline-flex; align-items: center; gap: 5px;
  transition: color var(--transition-fast), border-color var(--transition-fast);
}
.btn-obsidian:hover { color: var(--accent); border-color: var(--accent); text-decoration: none; }
.header-actions { display: flex; gap: 8px; align-items: center; }
.btn-delete {
  font-size: 12px; color: var(--text-muted); background: none;
  border: 1px solid var(--border); border-radius: var(--radius-md); padding: 5px 12px;
  display: inline-flex; align-items: center; gap: 5px;
  transition: color var(--transition-fast), border-color var(--transition-fast);
}
.btn-delete:hover { color: var(--red); border-color: var(--red); }
.fields {
  background: var(--bg-secondary); border: 1px solid var(--border);
  border-radius: var(--radius-lg); padding: 18px 20px; margin-bottom: 20px;
  display: flex; flex-direction: column; gap: 10px;
}
.field { display: flex; gap: 12px; }
.field-key { color: var(--text-muted); font-size: 11px; text-transform: uppercase; min-width: 100px; font-weight: 600; letter-spacing: 0.3px; padding-top: 1px; }
.field-value { color: var(--text-primary); font-size: 13px; }
.body-content {
  color: var(--text-secondary); font-size: 14px; line-height: 1.7;
  background: var(--bg-secondary); border: 1px solid var(--border);
  border-radius: var(--radius-lg); padding: 24px;
}
.attachments {
  margin-top: 20px; background: var(--bg-secondary);
  border: 1px solid var(--border); border-radius: var(--radius-lg);
  padding: 18px 20px;
}
.attachments-header {
  font-size: 11px; font-weight: 600; text-transform: uppercase;
  letter-spacing: 0.3px; color: var(--text-muted); margin-bottom: 12px;
}
.attachment-item {
  display: inline-block; text-decoration: none; color: var(--text-secondary);
}
.attachment-item img {
  max-width: 100%; max-height: 300px; border-radius: 6px;
  border: 1px solid var(--border); display: block;
}
.attachment-item img:hover { border-color: var(--accent); }
.attachment-name {
  font-size: 12px; color: var(--text-muted); margin-top: 6px; display: block;
}
</style>
