<script setup lang="ts">
import { ArrowLeft, X } from '@lucide/vue'

const route = useRoute()
const router = useRouter()
const api = useApi()
const entityType = route.params.type as string
const entityColor = useEntityColor(entityType)

const typeLabels: Record<string, string> = {
  npc: 'NPC',
  location: 'Location',
  faction: 'Faction',
  item: 'Item',
  lore: 'Lore',
  scene: 'Scene',
}

interface FieldDef {
  key: string
  label: string
  type: 'text' | 'select' | 'tags'
  options?: string[]
  placeholder?: string
}

const typeFields: Record<string, FieldDef[]> = {
  location: [
    { key: 'region', label: 'Region', type: 'text', placeholder: 'e.g. Northern Plains' },
    { key: 'locationType', label: 'Type', type: 'select', options: ['city', 'town', 'village', 'dungeon', 'wilderness', 'landmark', 'other'] },
    { key: 'status', label: 'Status', type: 'select', options: ['active', 'ruined', 'hidden', 'contested'] },
  ],
  npc: [
    { key: 'role', label: 'Role', type: 'text', placeholder: 'e.g. Blacksmith, Quest Giver' },
    { key: 'location', label: 'Location', type: 'text', placeholder: 'e.g. Thornfield Village' },
    { key: 'status', label: 'Status', type: 'select', options: ['alive', 'dead', 'missing', 'unknown'] },
  ],
  faction: [
    { key: 'factionType', label: 'Type', type: 'text', placeholder: 'e.g. Guild, Military, Religious' },
    { key: 'status', label: 'Status', type: 'select', options: ['active', 'disbanded', 'secret', 'rising'] },
  ],
  item: [
    { key: 'itemType', label: 'Type', type: 'text', placeholder: 'e.g. Weapon, Potion, Artifact' },
    { key: 'rarity', label: 'Rarity', type: 'select', options: ['common', 'uncommon', 'rare', 'very rare', 'legendary'] },
  ],
  lore: [
    { key: 'category', label: 'Category', type: 'text', placeholder: 'e.g. History, Religion, Magic' },
  ],
  scene: [
    { key: 'sceneType', label: 'Scene Type', type: 'select', options: ['combat', 'social', 'exploration', 'puzzle', 'roleplay', 'travel'] },
  ],
}

const fields = typeFields[entityType] ?? []

const name = ref('')
const tagInput = ref('')
const tags = ref<string[]>([])
const body = ref('')
const fieldValues = ref<Record<string, string>>({})
const saving = ref(false)
const error = ref('')

function slugify(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

function addTag() {
  const tag = tagInput.value.trim().toLowerCase()
  if (tag && !tags.value.includes(tag)) {
    tags.value.push(tag)
  }
  tagInput.value = ''
}

function removeTag(tag: string) {
  tags.value = tags.value.filter(t => t !== tag)
}

async function create() {
  const trimmedName = name.value.trim()
  if (!trimmedName) return

  const slug = slugify(trimmedName)
  if (!slug) return

  saving.value = true
  error.value = ''

  const data: Record<string, unknown> = { name: trimmedName }

  for (const field of fields) {
    const val = fieldValues.value[field.key]?.trim()
    if (val) data[field.key] = val
  }

  if (tags.value.length) data.tags = tags.value

  try {
    await api.post('/api/vault/entities', {
      type: entityType,
      slug,
      data,
      content: body.value,
    })
    router.push(`/world/${entityType}/${slug}`)
  } catch (e: unknown) {
    const err = e as { data?: { statusMessage?: string } }
    error.value = err.data?.statusMessage ?? 'Failed to create'
    saving.value = false
  }
}
</script>

<template>
  <div class="new-entity-page">
    <NuxtLink :to="`/world/${entityType}`" class="back-link"><ArrowLeft :size="14" /> Back to list</NuxtLink>

    <h1 :style="{ color: entityColor.color }">New {{ typeLabels[entityType] ?? entityType }}</h1>

    <form class="entity-form" @submit.prevent="create">
      <div class="form-group">
        <label for="name">Name *</label>
        <input
          id="name"
          v-model="name"
          placeholder="Enter name"
          required
          autofocus
        />
        <span v-if="name.trim()" class="slug-preview">slug: {{ slugify(name.trim()) }}</span>
      </div>

      <div v-for="field in fields" :key="field.key" class="form-group">
        <label :for="field.key">{{ field.label }}</label>
        <select
          v-if="field.type === 'select'"
          :id="field.key"
          v-model="fieldValues[field.key]"
        >
          <option value="">-- Select --</option>
          <option v-for="opt in field.options" :key="opt" :value="opt">{{ opt }}</option>
        </select>
        <input
          v-else
          :id="field.key"
          v-model="fieldValues[field.key]"
          :placeholder="field.placeholder"
        />
      </div>

      <div class="form-group">
        <label>Tags</label>
        <div class="tags-input">
          <div v-if="tags.length" class="tag-list">
            <span v-for="tag in tags" :key="tag" class="tag">
              {{ tag }}
              <button type="button" class="tag-remove" @click="removeTag(tag)"><X :size="10" /></button>
            </span>
          </div>
          <input
            v-model="tagInput"
            placeholder="Add tag and press Enter"
            @keydown.enter.prevent="addTag"
          />
        </div>
      </div>

      <div class="form-group">
        <label for="body">Description</label>
        <textarea
          id="body"
          v-model="body"
          rows="8"
          placeholder="Markdown description..."
        />
      </div>

      <p v-if="error" class="error">{{ error }}</p>

      <div class="form-actions">
        <button type="submit" class="btn-create" :disabled="saving || !name.trim()">
          {{ saving ? 'Creating...' : 'Create' }}
        </button>
        <NuxtLink :to="`/world/${entityType}`" class="btn-cancel">Cancel</NuxtLink>
      </div>
    </form>
  </div>
</template>

<style scoped>
.new-entity-page { padding: 32px; max-width: 640px; }
.back-link {
  color: var(--text-muted); font-size: 13px; display: inline-flex; align-items: center;
  gap: 4px; margin-bottom: 16px; text-decoration: none;
  transition: color var(--transition-fast);
}
.back-link:hover { color: var(--accent); text-decoration: none; }
h1 { font-size: 22px; font-weight: 700; margin-bottom: 24px; }

.entity-form { display: flex; flex-direction: column; gap: 22px; }

.form-group { display: flex; flex-direction: column; gap: 6px; }
.form-group label { font-size: 11px; font-weight: 600; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.5px; }
.form-group input,
.form-group select,
.form-group textarea {
  background: var(--bg-secondary); border: 1px solid var(--border); border-radius: var(--radius-md);
  color: var(--text-primary); padding: 10px 12px; font-size: 13px; font-family: inherit;
}
.form-group input:focus,
.form-group select:focus,
.form-group textarea:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 2px rgba(42, 181, 160, 0.15); }
.form-group textarea { resize: vertical; line-height: 1.6; }
.form-group select { cursor: pointer; }

.slug-preview { font-size: 11px; color: var(--text-muted); }

.tags-input { display: flex; flex-direction: column; gap: 6px; }
.tag-list { display: flex; gap: 5px; flex-wrap: wrap; }
.tag {
  display: flex; align-items: center; gap: 4px;
  background: var(--bg-tertiary); color: var(--text-secondary);
  font-size: 11px; padding: 3px 10px; border-radius: 10px;
  border: 1px solid var(--border);
}
.tag-remove {
  background: none; border: none; color: var(--text-muted);
  font-size: 10px; padding: 0 2px; cursor: pointer; line-height: 1;
  transition: color var(--transition-fast);
}
.tag-remove:hover { color: var(--red); }

.error { color: var(--red); font-size: 13px; }

.form-actions { display: flex; gap: 10px; padding-top: 8px; }
.btn-create {
  background: var(--accent-bg); border: 1px solid var(--accent-border);
  color: var(--accent); padding: 10px 24px; border-radius: var(--radius-md);
  font-size: 13px; font-weight: 600; cursor: pointer;
  transition: border-color var(--transition-fast), background var(--transition-fast);
}
.btn-create:hover { border-color: var(--accent); }
.btn-create:disabled { opacity: 0.5; cursor: not-allowed; }
.btn-cancel {
  padding: 10px 24px; border-radius: var(--radius-md); font-size: 13px;
  color: var(--text-muted); text-decoration: none; border: 1px solid var(--border);
  display: flex; align-items: center;
  transition: color var(--transition-fast), border-color var(--transition-fast);
}
.btn-cancel:hover { color: var(--text-primary); border-color: var(--border-hover); text-decoration: none; }
</style>
