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
    <article v-for="reference in references" :key="reference.id" class="ui-divider">
      <details>
        <summary>
          <span class="ui-label reference-kind" :class="reference.referenceType">{{ reference.referenceType }}</span>
          <strong>{{ reference.label }}</strong>
          <span v-if="reference.referenceType === 'adversary'" class="reference-stats">{{ reference.maxHp }} HP &middot; {{ reference.thresholdMajor }}/{{ reference.thresholdSevere }}</span>
          <span v-else-if="reference.statBlock" class="reference-stats">Difficulty {{ reference.statBlock.difficulty }}</span>
        </summary>
        <div class="reference-details">
          <EncounterStatBlock v-if="reference.statBlock" :entity-type="reference.referenceType" :data="reference.statBlock" :show-actions="!combatActive" compact />
          <CombatActionList v-if="combatActive && reference.statBlock" :data="reference.statBlock" :fear="fear" :disabled="pending" @use="action => emit('use-action', reference, action)" />
          <WikilinkBody v-if="reference.details" :text="reference.details" />
          <p v-if="reference.sourceEntitySlug" class="ui-help snapshot-note">Session copy &middot; Changes during play do not affect the library.</p>
        </div>
      </details>
      <button v-if="removable" type="button" class="remove-reference" :disabled="pending" :aria-label="`Remove ${reference.label} from roster`" @click="emit('remove', reference.id)"><Trash2 :size="12" /></button>
    </article>
  </div>
</template>

<style scoped>
/* hairline rows that open in place; shared looks live in assets/css/ui.css */
.encounter-references { display: flex; flex-direction: column; }
article { position: relative; }
summary { display: flex; align-items: baseline; gap: 12px; padding: 12px 26px 12px 8px; cursor: pointer; list-style: none; transition: background var(--transition-fast); }
summary::-webkit-details-marker { display: none; }
summary:hover { background: var(--accent-bg); }
summary::before { content: '+'; width: 10px; color: var(--accent); font-size: 13px; }
details[open] summary::before { content: '−'; }
summary strong { flex: 1; min-width: 0; font-family: var(--font-display); font-size: 16px; font-weight: 400; color: var(--text-primary); }
.reference-kind { min-width: 70px; }
.adversary { color: var(--entity-adversary); }
.environment { color: var(--entity-environment); }
.reference-stats { font-size: 12px; color: var(--text-secondary); font-variant-numeric: tabular-nums; }
.reference-details { padding: 0 8px 14px 30px; font-size: 13px; color: var(--text-secondary); }
.reference-details > :deep(.wikilink-body) { margin-top: 12px; }
.snapshot-note { margin-top: 10px; }
.remove-reference { position: absolute; top: 14px; right: 4px; display: inline-flex; padding: 0; border: none; background: none; color: var(--text-muted); }
.remove-reference:hover { color: var(--red); }
summary:focus-visible, button:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
@media (max-width: 600px) { summary { flex-wrap: wrap; gap: 6px; } .reference-stats { margin-left: 92px; } }
</style>
