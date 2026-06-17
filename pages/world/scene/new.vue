<script setup lang="ts">
import { ArrowLeft, X } from '@lucide/vue'

const router = useRouter()
const api = useApi()
const entityColor = useEntityColor('scene')

const sceneTypes = ['combat', 'social', 'exploration', 'puzzle', 'roleplay', 'travel']

const name = ref('')
const sceneType = ref('')
const tagInput = ref('')
const tags = ref<string[]>([])
const body = ref('')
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
  if (sceneType.value) data.sceneType = sceneType.value
  if (tags.value.length) data.tags = tags.value

  try {
    const content = body.value.trim() ? `## Description\n${body.value.trim()}` : ''
    await api.post('/api/vault/entities', {
      type: 'scene',
      slug,
      data,
      content,
    })
    router.push(`/world/scene/${slug}`)
  } catch (e: unknown) {
    const err = e as { data?: { statusMessage?: string } }
    error.value = err.data?.statusMessage ?? 'Failed to create'
    saving.value = false
  }
}
</script>

<template>
  <div class="new-entity-page">
    <NuxtLink to="/world/scene" class="back-link"><ArrowLeft :size="14" /> Back to scenes</NuxtLink>

    <h1 :style="{ color: entityColor.color }">New Scene</h1>

    <form class="entity-form" @submit.prevent="create">
      <div class="form-group">
        <label for="name">Name *</label>
        <input
          id="name"
          v-model="name"
          placeholder="Enter scene name"
          required
          autofocus
        />
        <span v-if="name.trim()" class="slug-preview">slug: {{ slugify(name.trim()) }}</span>
      </div>

      <div class="form-group">
        <label for="sceneType">Scene Type</label>
        <select id="sceneType" v-model="sceneType">
          <option value="">-- Select --</option>
          <option v-for="t in sceneTypes" :key="t" :value="t">{{ t }}</option>
        </select>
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
          placeholder="Initial scene description..."
        />
      </div>

      <p v-if="error" class="error">{{ error }}</p>

      <div class="form-actions">
        <button type="submit" class="btn-create" :disabled="saving || !name.trim()">
          {{ saving ? 'Creating...' : 'Create' }}
        </button>
        <NuxtLink to="/world/scene" class="btn-cancel">Cancel</NuxtLink>
      </div>
    </form>
  </div>
</template>

<style scoped>
.new-entity-page { padding: 32px; max-width: 700px; }
.back-link { color: var(--text-muted); font-size: 13px; display: inline-flex; align-items: center; gap: 4px; margin-bottom: 16px; text-decoration: none; }
.back-link:hover { color: var(--accent); }
h1 { font-size: 24px; font-weight: 600; margin-bottom: 24px; }

.entity-form { display: flex; flex-direction: column; gap: 20px; }

.form-group { display: flex; flex-direction: column; gap: 6px; }
.form-group label { font-size: 12px; font-weight: 600; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.5px; }
.form-group input,
.form-group select,
.form-group textarea {
  background: var(--bg-secondary); border: 1px solid var(--border); border-radius: 6px;
  color: var(--text-primary); padding: 8px 12px; font-size: 13px; font-family: inherit;
}
.form-group input:focus,
.form-group select:focus,
.form-group textarea:focus { outline: none; border-color: var(--accent); }
.form-group textarea { resize: vertical; line-height: 1.6; }
.form-group select { cursor: pointer; }

.slug-preview { font-size: 11px; color: var(--text-muted); }

.tags-input { display: flex; flex-direction: column; gap: 6px; }
.tag-list { display: flex; gap: 4px; flex-wrap: wrap; }
.tag {
  display: flex; align-items: center; gap: 4px;
  background: var(--bg-tertiary); color: var(--text-secondary);
  font-size: 11px; padding: 2px 8px; border-radius: 8px;
}
.tag-remove {
  background: none; border: none; color: var(--text-muted);
  font-size: 10px; padding: 0 2px; cursor: pointer; line-height: 1;
}
.tag-remove:hover { color: var(--red); }

.error { color: var(--red); font-size: 13px; }

.form-actions { display: flex; gap: 8px; padding-top: 4px; }
.btn-create {
  background: var(--accent-bg); border: 1px solid var(--accent-border);
  color: var(--accent); padding: 8px 20px; border-radius: 6px;
  font-size: 13px; font-weight: 600; cursor: pointer;
}
.btn-create:disabled { opacity: 0.5; cursor: not-allowed; }
.btn-cancel {
  padding: 8px 20px; border-radius: 6px; font-size: 13px;
  color: var(--text-muted); text-decoration: none; border: 1px solid var(--border);
  display: flex; align-items: center;
}
.btn-cancel:hover { color: var(--text-primary); border-color: var(--text-muted); }
</style>
