<script setup lang="ts">
import { ArrowLeft, Plus, X } from '@lucide/vue'
import { isEncounterEntityType } from '~/utils/encounter'

const route = useRoute()
const router = useRouter()
const api = useApi()
const entityType = route.params.type as string
const encounterType = computed(() => isEncounterEntityType(entityType) ? entityType : null)
const entityColor = useEntityColor(entityType)
const requestedReturnTo = typeof route.query.returnTo === 'string' ? route.query.returnTo : ''
const returnTo = requestedReturnTo.startsWith('/') && !requestedReturnTo.startsWith('//')
  ? requestedReturnTo
  : ''
const cancelTarget = returnTo || `/world/${entityType}`

const typeLabels: Record<string, string> = {
  npc: 'NPC',
  location: 'Location',
  faction: 'Faction',
  item: 'Item',
  lore: 'Lore',
  scene: 'Scene',
  pc: 'PC',
  adversary: 'Stat block',
  environment: 'Environment',
  gmnote: 'GM note',
}

interface FieldDef {
  key: string
  label: string
  type: 'text' | 'select' | 'tags' | 'number'
  options?: string[]
  placeholder?: string
  group?: string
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
  pc: [
    { key: 'player', label: 'Player', type: 'text', placeholder: 'Real player name' },
    { key: 'heritage', label: 'Heritage', type: 'text', placeholder: 'e.g. Galapa, Firbolg' },
    { key: 'community', label: 'Community', type: 'text', placeholder: 'e.g. Orderborne, Wanderborne' },
    { key: 'class', label: 'Class', type: 'text', placeholder: 'e.g. Guardian, Seraph' },
    { key: 'subclass', label: 'Subclass', type: 'text', placeholder: 'e.g. Stalwart, Vengeance' },
    { key: 'level', label: 'Level', type: 'number', placeholder: '1' },
    { key: 'evasion', label: 'Evasion', type: 'number', placeholder: '10', group: 'Defense' },
    { key: 'armor_score', label: 'Armor', type: 'number', placeholder: '0', group: 'Defense' },
    { key: 'armor_slots', label: 'Armor Slots', type: 'number', placeholder: '0', group: 'Defense' },
    { key: 'max_hp', label: 'Max HP', type: 'number', placeholder: '6', group: 'Hit Points & Stress' },
    { key: 'max_stress', label: 'Max Stress', type: 'number', placeholder: '6', group: 'Hit Points & Stress' },
    { key: 'threshold_major', label: 'Major', type: 'number', placeholder: '2', group: 'Damage Thresholds' },
    { key: 'threshold_severe', label: 'Severe', type: 'number', placeholder: '4', group: 'Damage Thresholds' },
    { key: 'max_hope', label: 'Max Hope', type: 'number', placeholder: '6', group: 'Resources' },
    { key: 'current_hope', label: 'Current Hope', type: 'number', placeholder: '2', group: 'Resources' },
    { key: 'proficiency', label: 'Proficiency', type: 'number', placeholder: '2', group: 'Resources' },
    { key: 'experiences', label: 'Experiences', type: 'text', placeholder: 'e.g. Streetwise +2, Noble Etiquette +2' },
    { key: 'agility', label: 'Agility', type: 'number', placeholder: '0', group: 'Traits' },
    { key: 'strength', label: 'Strength', type: 'number', placeholder: '0', group: 'Traits' },
    { key: 'finesse', label: 'Finesse', type: 'number', placeholder: '0', group: 'Traits' },
    { key: 'instinct', label: 'Instinct', type: 'number', placeholder: '0', group: 'Traits' },
    { key: 'presence', label: 'Presence', type: 'number', placeholder: '0', group: 'Traits' },
    { key: 'knowledge', label: 'Knowledge', type: 'number', placeholder: '0', group: 'Traits' },
    { key: 'notes', label: 'Notes', type: 'text', placeholder: 'Key facts, hooks...' },
  ],
}

const fields = typeFields[entityType] ?? []
const ungroupedFields = computed(() => fields.filter(f => !f.group))
const fieldGroups = computed(() => {
  const groups: Array<{ name: string; fields: FieldDef[] }> = []
  for (const field of fields) {
    if (!field.group) continue
    let group = groups.find(g => g.name === field.group)
    if (!group) {
      group = { name: field.group, fields: [] }
      groups.push(group)
    }
    group.fields.push(field)
  }
  return groups
})

// same faded art behind the header as the list page for this type
const artOwner = artOwnerType(entityType)
const { images: tokens } = useTokenImages(artOwner ?? 'adversary_token')
const backdrop = computed(() => artOwner ? Object.values(tokens.value).map(t => t?.url).filter(Boolean).slice(0, 4) as string[] : [])
const { request: campaignRegistry } = useCampaignRegistry()
const campaignName = computed(() => {
  const reg = campaignRegistry.data.value
  return reg?.campaigns?.find(c => String(c.id) === reg.settings?.active_campaign_id)?.name ?? ''
})
const typeLabel = typeLabels[entityType] ?? entityType
const eyebrow = computed(() => ['World', campaignName.value, `New ${typeLabel}`].filter(Boolean).join(' · '))

function toggleOption(key: string, option: string) {
  fieldValues.value[key] = fieldValues.value[key] === option ? '' : option
}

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

  try {
    const data: Record<string, unknown> = { name: trimmedName, slug }

    for (const field of fields) {
      const raw = fieldValues.value[field.key]
      const val = raw != null && raw !== '' ? String(raw).trim() : undefined
      if (val !== undefined && val !== '') {
        if (field.type === 'number') {
          const n = Number(val)
          if (!isNaN(n)) data[field.key] = n
        } else {
          data[field.key] = val
        }

      }
    }

    if (tags.value.length) data.tags = tags.value
    if (entityType === 'pc') {
      data.current_hp = Number(data.max_hp) || 0
      data.current_stress = 0
      data.armor_slots_used = 0
      data.conditions = ''
      data.current_hope = Number(data.current_hope) || 0
    }

    await api.post('/api/vault/entities', {
      type: entityType,
      slug,
      data,
      content: body.value,
    })
    router.push(returnTo || `/world/${entityType}/${slug}`)
  } catch (e: unknown) {
    const err = e as { data?: { statusMessage?: string } }
    error.value = err.data?.statusMessage ?? 'Failed to create'
    saving.value = false
  }
}

async function createEncounter(input: { data: Record<string, unknown>; body: string }) {
  const name = String(input.data.name ?? '').trim()
  const slug = slugify(name)
  if (!slug) {
    error.value = 'Use at least one letter or number in the name to create a vault slug.'
    return
  }
  saving.value = true
  error.value = ''
  try {
    await api.post('/api/vault/entities', {
      type: entityType,
      slug,
      data: { ...input.data, name, slug },
      content: input.body,
    })
    await router.push(returnTo || `/world/${entityType}/${slug}`)
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Could not create the prepared entry.'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="ui-page">
    <Teleport to="#page-title">
      <NuxtLink :to="cancelTarget" class="back-link" aria-label="Back"><ArrowLeft :size="14" /></NuxtLink>
    </Teleport>

    <template v-if="encounterType">
      <PageHero :eyebrow="eyebrow" :title="`New ${typeLabel.toLowerCase()}`" :backdrop="backdrop" />
      <EncounterTemplateForm :entity-type="encounterType" :saving="saving" :submit-label="`Create ${typeLabel.toLowerCase()}`" @submit="createEncounter" @cancel="router.push(cancelTarget)" />
      <p v-if="error" class="error" role="alert">{{ error }}</p>
    </template>

    <form v-else class="entity-form" autocomplete="off" @submit.prevent="create">
      <PageHero :eyebrow="eyebrow" :backdrop="backdrop">
        <template #title>
          <input
            id="name"
            v-model="name"
            class="ui-title-input"
            :placeholder="`Name your ${typeLabel}`"
            :aria-label="`${typeLabel} name`"
            :style="{ '--title-color': entityColor.color }"
            required
            autofocus
          />
        </template>
        <template #action>
          <div class="hero-actions">
            <NuxtLink :to="cancelTarget" class="ui-text-btn">Cancel</NuxtLink>
            <button type="submit" class="ui-btn-outline" :disabled="saving || !name.trim()">
              <Plus :size="14" /> {{ saving ? 'Creating…' : `Create ${typeLabel}` }}
            </button>
          </div>
        </template>
      </PageHero>

      <p v-if="error" class="error" role="alert">{{ error }}</p>

      <div class="ui-two-col">
        <div class="form-main">
          <div v-for="group in fieldGroups" :key="group.name" class="field-group">
            <h2 class="ui-section-heading">{{ group.name }}</h2>
            <div class="field-group-row">
              <label v-for="field in group.fields" :key="field.key" class="field-group-item">
                <span class="ui-label">{{ field.label }}</span>
                <input v-model="fieldValues[field.key]" class="ui-underline-input" type="number" :placeholder="field.placeholder" />
              </label>
            </div>
          </div>

          <h2 class="ui-section-heading"><label for="body">Description</label></h2>
          <textarea
            id="body"
            v-model="body"
            class="ui-writing body-input"
            rows="12"
            placeholder="What should you remember at the table? Markdown and [[wikilinks]] work here."
            @keydown.meta.enter.prevent="create"
            @keydown.ctrl.enter.prevent="create"
          />
        </div>

        <aside class="ui-rail">
          <div v-for="field in ungroupedFields" :key="field.key" class="fact">
            <label :for="field.type === 'select' ? undefined : field.key" class="ui-label">{{ field.label }}</label>
            <div v-if="field.type === 'select'" class="ui-pills" role="radiogroup" :aria-label="field.label">
              <button
                v-for="opt in field.options"
                :key="opt"
                type="button"
                class="ui-pill"
                role="radio"
                :aria-checked="fieldValues[field.key] === opt"
                :class="{ active: fieldValues[field.key] === opt }"
                @click="toggleOption(field.key, opt)"
              >{{ opt }}</button>
            </div>
            <input
              v-else
              :id="field.key"
              v-model="fieldValues[field.key]"
              class="ui-underline-input"
              :type="field.type === 'number' ? 'number' : 'text'"
              :placeholder="field.placeholder"
            />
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
.ui-pills { gap: 6px; }
.ui-pill.active:not(button) { cursor: default; }
.tag-remove { display: inline-flex; padding: 0; background: none; border: none; color: var(--text-muted); cursor: pointer; }
.tag-remove:hover { color: var(--red); }

/* PC stat groups: number row under a section heading */
.field-group-row { display: flex; gap: 20px; flex-wrap: wrap; }
.field-group-item { display: flex; flex-direction: column; gap: 4px; flex: 1; min-width: 72px; }
.field-group-item input { font-family: var(--font-display); font-size: 18px; text-align: center; }

</style>
