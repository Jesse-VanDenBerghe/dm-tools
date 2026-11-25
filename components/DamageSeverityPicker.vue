<script setup lang="ts">
type DamageTier = 'minor' | 'major' | 'severe'

const props = withDefaults(defineProps<{
  thresholdMajor: number
  thresholdSevere: number
  selectedTier?: DamageTier | null
  compact?: boolean
  disabled?: boolean
}>(), {
  selectedTier: null,
  compact: false,
  disabled: false,
})

const emit = defineEmits<{ select: [tier: DamageTier] }>()

const outcomes = computed(() => [
  { tier: 'minor' as const, hp: 1, range: `< ${props.thresholdMajor}` },
  { tier: 'major' as const, hp: 2, range: `${props.thresholdMajor}–${Math.max(props.thresholdMajor, props.thresholdSevere - 1)}` },
  { tier: 'severe' as const, hp: 3, range: `≥ ${props.thresholdSevere}` },
])
</script>

<template>
  <div class="damage-severity-picker" :class="{ compact }" role="group" aria-label="Damage severity">
    <template v-for="(outcome, index) in outcomes" :key="outcome.tier">
      <button
        type="button"
        class="severity-choice"
        :class="[`tier-${outcome.tier}`, { selected: selectedTier === outcome.tier }]"
        :aria-pressed="selectedTier === outcome.tier"
        :data-initial-focus="index === 0 ? '' : undefined"
        :disabled="disabled"
        @click="emit('select', outcome.tier)"
      >
        <span>{{ outcome.tier }}</span>
        <strong>{{ outcome.hp }} HP</strong>
        <small>{{ outcome.range }}</small>
      </button>
      <span v-if="index < 2" class="threshold-divider" aria-hidden="true">
        <b>{{ index === 0 ? thresholdMajor : thresholdSevere }}</b>
        <small>{{ index === 0 ? 'Major' : 'Severe' }}</small>
      </span>
    </template>
  </div>
</template>

<style scoped>
.damage-severity-picker {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: stretch;
  gap: 6px;
}
.severity-choice {
  display: flex;
  min-width: 0;
  min-height: 108px;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 12px 6px;
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--bg-tertiary);
  color: var(--text-primary);
  cursor: pointer;
  text-transform: capitalize;
  transition: border-color var(--transition-fast), background var(--transition-fast), transform var(--transition-fast);
}
.severity-choice:hover:not(:disabled) { transform: translateY(-2px); }
.severity-choice:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
.severity-choice:disabled { opacity: .6; cursor: default; }
.severity-choice.selected { border-color: var(--accent); background: var(--accent-bg); }
.tier-minor:hover:not(:disabled) { border-color: var(--blue); background: color-mix(in srgb, var(--blue) 10%, var(--bg-tertiary)); }
.tier-major:hover:not(:disabled) { border-color: var(--accent); background: var(--accent-bg); }
.tier-severe:hover:not(:disabled) { border-color: var(--red); background: color-mix(in srgb, var(--red) 10%, var(--bg-tertiary)); }
.severity-choice span { font-size: 13px; }
.severity-choice strong { font-size: 20px; font-variant-numeric: tabular-nums; }
.severity-choice small { color: var(--text-secondary); font-size: 10px; }
.threshold-divider {
  display: flex;
  min-width: 34px;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  color: var(--text-muted);
  font-size: 10px;
}
.threshold-divider b { color: var(--accent); font-size: 20px; line-height: 1; font-weight: 700; font-variant-numeric: tabular-nums; }
.threshold-divider small { writing-mode: vertical-rl; font-size: 8px; letter-spacing: .5px; text-transform: uppercase; }
.compact { gap: 4px; }
.compact .severity-choice {
  min-height: 58px;
  gap: 2px;
  padding: 5px 3px;
  color: var(--text-secondary);
  border-radius: 4px;
}
.compact .severity-choice.selected { color: var(--accent); }
.compact .severity-choice span { font-size: 12px; }
.compact .severity-choice strong { color: var(--text-primary); font-size: 12px; }
.compact .severity-choice small { font-size: 9px; }
.compact .threshold-divider { min-width: 26px; }
.compact .threshold-divider b { font-size: 18px; }
.compact .threshold-divider small { font-size: 8px; }
@media (max-width: 600px) {
  .damage-severity-picker { gap: 3px; }
  .severity-choice { min-height: 96px; }
  .threshold-divider { min-width: 26px; }
}
</style>
