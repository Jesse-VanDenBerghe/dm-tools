<script setup lang="ts">
import { ArrowLeft, X } from '@lucide/vue'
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
  adversary: 'Adversary',
  environment: 'Environment',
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
  <div class="new-entity-page">
    <Teleport to="#page-title">
      <NuxtLink :to="cancelTarget" class="back-link"><ArrowLeft :size="14" /></NuxtLink>
      <h1 class="topbar-h1" :style="{ color: entityColor.color }">New {{ typeLabels[entityType] ?? entityType }}</h1>
    </Teleport>

    <template v-if="encounterType">
      <EncounterTemplateForm :entity-type="encounterType" :saving="saving" :submit-label="`Create ${typeLabels[entityType]?.toLowerCase()}`" @submit="createEncounter" @cancel="router.push(cancelTarget)" />
      <p v-if="error" class="error" role="alert">{{ error }}</p>
    </template>
    <form v-else class="entity-form" autocomplete="off" @submit.prevent="create">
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

      <div v-for="field in ungroupedFields" :key="field.key" class="form-group">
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
          v-else-if="field.type === 'number'"
          :id="field.key"
          v-model="fieldValues[field.key]"
          type="number"
          :placeholder="field.placeholder"
        />
        <input
          v-else
          :id="field.key"
          v-model="fieldValues[field.key]"
          :placeholder="field.placeholder"
        />
      </div>

      <div v-for="group in fieldGroups" :key="group.name" class="field-group">
        <div class="field-group-label">{{ group.name }}</div>
        <div class="field-group-row">
          <div v-for="field in group.fields" :key="field.key" class="field-group-item">
            <label :for="field.key">{{ field.label }}</label>
            <input
              :id="field.key"
              v-model="fieldValues[field.key]"
              type="number"
              :placeholder="field.placeholder"
            />
          </div>
        </div>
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
        <NuxtLink :to="cancelTarget" class="btn-cancel">Cancel</NuxtLink>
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

.field-group { display: flex; flex-direction: column; gap: 10px; }
.field-group-label {
  font-family: var(--font-display);
  font-size: 10px; font-weight: 400; color: var(--accent);
  text-transform: uppercase; letter-spacing: 1.5px;
}
.field-group-row {
  display: flex; gap: 16px; flex-wrap: wrap;
}
.field-group-item {
  display: flex; flex-direction: column; gap: 4px; flex: 1; min-width: 70px;
}
.field-group-item label {
  font-family: var(--font-display);
  font-size: 9px; font-weight: 400; color: var(--text-muted);
  text-transform: uppercase; letter-spacing: 0.5px;
}
.field-group-item input {
  background: none; border: none;
  border-bottom: 1px solid rgba(208, 152, 92, 0.3);
  border-radius: 0; color: var(--text-primary);
  padding: 6px 0; font-size: 15px; font-family: var(--font-display);
  text-align: center;
  transition: border-color var(--transition-fast);
}
.field-group-item input:focus {
  outline: none; border-bottom-color: var(--accent); box-shadow: none;
}
.field-group-item input::placeholder { color: var(--text-muted); opacity: 0.3; }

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
