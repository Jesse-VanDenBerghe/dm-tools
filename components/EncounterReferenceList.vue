<script setup lang="ts">
import { Trash2 } from '@lucide/vue'
import type { SessionReference } from '~/types/daggerheart'
import type { EncounterAction } from '~/types/encounterActions'

withDefaults(defineProps<{
  references: SessionReference[]
  removable?: boolean
  pending?: boolean
  combatActive?: boolean
  fear?: number
}>(), { removable: false, pending: false, combatActive: false, fear: 0 })

const emit = defineEmits<{ remove: [referenceId: number]; 'use-action': [reference: SessionReference, action: EncounterAction] }>()
</script>

<template>
  <div class="encounter-references">
    <article v-for="reference in references" :key="reference.id">
      <details>
        <summary>
          <span class="reference-kind" :class="reference.referenceType">{{ reference.referenceType }}</span>
          <strong>{{ reference.label }}</strong>
          <span v-if="reference.referenceType === 'adversary'" class="reference-stats">{{ reference.maxHp }} HP &middot; {{ reference.thresholdMajor }}/{{ reference.thresholdSevere }}</span>
          <span v-else-if="reference.statBlock" class="reference-stats">Difficulty {{ reference.statBlock.difficulty }}</span>
        </summary>
        <div class="reference-details">
          <EncounterStatBlock v-if="reference.statBlock" :entity-type="reference.referenceType" :data="reference.statBlock" :show-actions="!combatActive" compact />
          <CombatActionList v-if="combatActive && reference.statBlock" :data="reference.statBlock" :fear="fear" :disabled="pending" @use="action => emit('use-action', reference, action)" />
          <WikilinkBody v-if="reference.details" :text="reference.details" />
          <p v-if="reference.sourceEntitySlug" class="snapshot-note">Session copy &middot; Changes during play do not affect the library.</p>
        </div>
      </details>
      <button v-if="removable" type="button" class="remove-reference" :disabled="pending" :aria-label="`Remove ${reference.label} from roster`" @click="emit('remove', reference.id)"><Trash2 :size="12" /></button>
    </article>
  </div>
</template>

<style scoped>
.encounter-references { display: flex; flex-direction: column; }
article { position: relative; border-top: 1px solid var(--border); }
summary { display: flex; align-items: baseline; gap: 10px; padding: 10px 26px 10px 0; cursor: pointer; }
summary::before { content: '+'; color: var(--text-secondary); font-size: 13px; }
details[open] summary::before { content: '-'; }
summary strong { flex: 1; font-size: 12px; font-weight: 500; color: var(--text-primary); }
.reference-kind { min-width: 70px; font-size: 9px; }
.adversary { color: var(--entity-adversary); }
.environment { color: var(--entity-environment); }
.reference-stats { font-size: 10px; color: var(--text-secondary); }
.reference-details { padding: 0 8px 12px 22px; font-size: 12px; color: var(--text-secondary); }
.reference-details > :deep(.wikilink-body) { margin-top: 12px; }
.snapshot-note { margin-top: 10px; font-size: 10px; color: var(--text-secondary); }
.remove-reference { position: absolute; top: 10px; right: 0; padding: 3px; border: none; background: none; color: var(--text-secondary); }
.remove-reference:hover { color: var(--red); }
summary:focus-visible, button:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
@media (max-width: 600px) { summary { flex-wrap: wrap; gap: 6px; } .reference-stats { margin-left: 92px; } }
</style>
