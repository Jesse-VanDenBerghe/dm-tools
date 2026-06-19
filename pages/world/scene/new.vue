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

  const data: Record<string, unknown> = { name: trimmedName, slug }
  if (sceneType.value) data.sceneType = sceneType.value
  if (tags.value.length) data.tags = tags.value

  try {
    const content = body.value.trim()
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
    <Teleport to="#page-title">
      <NuxtLink to="/world/scene" class="back-link"><ArrowLeft :size="14" /></NuxtLink>
      <h1 class="topbar-h1" :style="{ color: entityColor.color }">New Scene</h1>
    </Teleport>

    <form class="entity-form" autocomplete="off" @submit.prevent="create">
      <div class="form-group name-group">
        <input
          id="name"
          v-model="name"
          class="name-input"
          placeholder="Untitled"
          required
          autofocus
        />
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
.new-entity-page { padding: 28px 32px; }
.topbar-h1 { font-family: var(--font-display); font-size: 20px; font-weight: 400; margin: 0; }
.back-link {
  position: absolute; left: 20px; top: 50%; transform: translateY(-50%);
  display: inline-flex; align-items: center;
  color: var(--accent); text-decoration: none;
  transition: opacity var(--transition-fast);
}
.back-link:hover { opacity: 0.7; text-decoration: none; }

.entity-form { display: flex; flex-direction: column; gap: 24px; }

.form-group { display: flex; flex-direction: column; gap: 6px; }
.form-group label {
  font-family: var(--font-display); font-size: 11px; font-weight: 400; color: var(--accent);
  text-transform: uppercase; letter-spacing: 0.8px;
}
.name-group label { display: none; }
.name-input {
  background: none; border: none; border-bottom: 1px solid rgba(208, 152, 92, 0.4);
  border-radius: 0; color: var(--text-primary); padding: 8px 0;
  font-family: var(--font-display); font-size: 22px; font-weight: 400;
  transition: border-color var(--transition-fast);
}
.name-input:focus {
  outline: none; border-bottom-color: var(--accent);
  box-shadow: none;
}
.name-input::placeholder { color: var(--text-muted); opacity: 0.4; }
.name-input:-webkit-autofill,
.name-input:-webkit-autofill:hover,
.name-input:-webkit-autofill:focus {
  -webkit-text-fill-color: var(--text-primary);
  -webkit-box-shadow: 0 0 0 1000px var(--bg-primary) inset;
  transition: background-color 5000s ease-in-out 0s;
}

.form-group input:not(.name-input),
.form-group select,
.form-group textarea {
  background: none; border: none;
  border-bottom: 1px solid rgba(208, 152, 92, 0.3);
  border-radius: 0; color: var(--text-primary);
  padding: 8px 0; font-size: 13px; font-family: inherit;
  transition: border-color var(--transition-fast);
}
.form-group input:not(.name-input):focus,
.form-group select:focus,
.form-group textarea:focus {
  outline: none;
  border-bottom-color: var(--accent);
  box-shadow: none;
}
.form-group textarea {
  resize: vertical; line-height: 1.6;
  border: 1px solid rgba(208, 152, 92, 0.25);
  border-radius: var(--radius-sm);
  padding: 10px 12px;
  min-height: 160px;
}
.form-group textarea:focus {
  border-color: rgba(208, 152, 92, 0.5);
}
.form-group select { cursor: pointer; }
.form-group input::placeholder,
.form-group textarea::placeholder { color: var(--text-muted); opacity: 0.5; }
.form-group input:-webkit-autofill,
.form-group input:-webkit-autofill:hover,
.form-group input:-webkit-autofill:focus {
  -webkit-text-fill-color: var(--text-primary);
  -webkit-box-shadow: 0 0 0 1000px var(--bg-primary) inset;
  transition: background-color 5000s ease-in-out 0s;
}

.tags-input { display: flex; flex-direction: column; gap: 6px; }
.tag-list { display: flex; gap: 5px; flex-wrap: wrap; }
.tag {
  display: flex; align-items: center; gap: 4px;
  background: none; color: var(--accent);
  font-size: 11px; padding: 2px 8px; border-radius: var(--radius-sm);
  border: 1px dashed rgba(208, 152, 92, 0.3);
}
.tag-remove {
  background: none; border: none; color: var(--text-muted);
  font-size: 10px; padding: 0 2px; cursor: pointer; line-height: 1;
  transition: color var(--transition-fast);
}
.tag-remove:hover { color: var(--red); }

.error { color: var(--red); font-size: 13px; }

.form-actions { display: flex; gap: 12px; padding-top: 4px; }
.btn-create {
  background: none; border: none;
  color: var(--accent); padding: 8px 0;
  font-size: 13px; font-weight: 600; cursor: pointer;
  transition: opacity var(--transition-fast);
}
.btn-create:hover { opacity: 0.8; }
.btn-create:disabled { opacity: 0.3; cursor: not-allowed; }
.btn-cancel {
  padding: 8px 0; font-size: 13px;
  color: var(--text-muted); text-decoration: none;
  display: flex; align-items: center; border: none; background: none;
  transition: color var(--transition-fast);
}
.btn-cancel:hover { color: var(--text-primary); text-decoration: none; }
</style>
