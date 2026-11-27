<script setup lang="ts">
import { ArrowLeft, Plus, X } from '@lucide/vue'

const router = useRouter()
const route = useRoute()
const api = useApi()

// Opened from a thread in Prep: link the new scene to that thread and go back there
const threadId = computed(() => Number(route.query.threadId) || null)
const returnTo = computed(() => {
  const path = String(route.query.returnTo ?? '')
  return path.startsWith('/') && !path.startsWith('//') ? path : null
})
const entityColor = useEntityColor('scene')

const sceneTypes = ['combat', 'social', 'exploration', 'puzzle', 'roleplay', 'travel']

const name = ref('')
const sceneType = ref('')
const tagInput = ref('')
const tags = ref<string[]>([])
const body = ref('')
const saving = ref(false)
const error = ref('')

function toggleSceneType(t: string) {
  sceneType.value = sceneType.value === t ? '' : t
}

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
    if (threadId.value) {
      try {
        const linked = await api.get<string[]>(`/api/threads/${threadId.value}/scenes`)
        await api.put(`/api/threads/${threadId.value}/scenes`, { sceneSlugs: [...new Set([...linked, slug])] })
      } catch {
        // the scene exists; open it rather than offer a retry that would fail on the duplicate slug (link it from Prep)
        router.push(`/world/scene/${slug}`)
        return
      }
    }
    router.push(returnTo.value ?? `/world/scene/${slug}`)
  } catch (e: unknown) {
    const err = e as { data?: { statusMessage?: string } }
    error.value = err.data?.statusMessage ?? 'Failed to create'
    saving.value = false
  }
}
</script>

<template>
  <div class="ui-page">
    <Teleport to="#page-title">
      <NuxtLink to="/world/scene" class="back-link" aria-label="Back"><ArrowLeft :size="14" /></NuxtLink>
    </Teleport>

    <form class="entity-form" autocomplete="off" @submit.prevent="create">
      <PageHero eyebrow="World · New Scene">
        <template #title>
          <input
            id="name"
            v-model="name"
            class="ui-title-input"
            placeholder="Name your Scene"
            aria-label="Scene name"
            :style="{ '--title-color': entityColor.color }"
            required
            autofocus
          />
        </template>
        <template #action>
          <div class="hero-actions">
            <NuxtLink to="/world/scene" class="ui-text-btn">Cancel</NuxtLink>
            <button type="submit" class="ui-btn-outline" :disabled="saving || !name.trim()">
              <Plus :size="14" /> {{ saving ? 'Creating…' : 'Create Scene' }}
            </button>
          </div>
        </template>
      </PageHero>

      <p v-if="error" class="error" role="alert">{{ error }}</p>

      <div class="ui-two-col">
        <div>
          <h2 class="ui-section-heading"><label for="body">Description</label></h2>
          <textarea
            id="body"
            v-model="body"
            class="ui-writing body-input"
            rows="12"
            placeholder="What happens here, and what should you remember at the table? Markdown and [[wikilinks]] work here."
          />
        </div>

        <aside class="ui-rail">
          <div class="fact">
            <span class="ui-label">Scene type</span>
            <div class="ui-pills" role="radiogroup" aria-label="Scene type">
              <button
                v-for="t in sceneTypes"
                :key="t"
                type="button"
                class="ui-pill"
                role="radio"
                :aria-checked="sceneType === t"
                :class="{ active: sceneType === t }"
                @click="toggleSceneType(t)"
              >{{ t }}</button>
            </div>
          </div>

          <div class="fact">
            <label for="tag-input" class="ui-label">Tags</label>
            <div v-if="tags.length" class="ui-pills">
              <span v-for="tag in tags" :key="tag" class="ui-pill active">
                {{ tag }}
                <button type="button" class="tag-remove" :aria-label="`Remove ${tag}`" @click="removeTag(tag)"><X :size="10" /></button>
              </span>
            </div>
            <input
              id="tag-input"
              v-model="tagInput"
              class="ui-underline-input"
              placeholder="Add a tag, press Enter"
              @keydown.enter.prevent="addTag"
            />
          </div>
        </aside>
      </div>
    </form>
  </div>
</template>

<style scoped>
/* create-page-only pieces; shared looks live in assets/css/ui.css */
.back-link {
  position: absolute; left: 20px; top: 50%; transform: translateY(-50%);
  display: inline-flex; align-items: center; color: var(--accent); text-decoration: none;
  transition: opacity var(--transition-fast);
}
.back-link:hover { opacity: 0.7; text-decoration: none; }

.hero-actions { display: flex; align-items: center; gap: 16px; }
.error { color: var(--red); font-size: 13px; margin: 8px 0 0; }

.ui-section-heading label { cursor: text; }
.body-input { min-height: 280px; }

.fact { display: flex; flex-direction: column; gap: 6px; }
.ui-pill { text-transform: capitalize; }
.ui-pill.active:not(button) { cursor: default; text-transform: none; }
.tag-remove { display: inline-flex; padding: 0; background: none; border: none; color: var(--text-muted); cursor: pointer; }
.tag-remove:hover { color: var(--red); }
</style>
