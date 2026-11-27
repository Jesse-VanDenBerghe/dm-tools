<script setup lang="ts">
import type { TokenImage } from '~/server/utils/tableTokens'

// A single choice as a row of chips (radio semantics) instead of a dropdown; ←/→ move between them.
// With `art`, each choice is a faded art tile (.ui-art-row.mini) showing its image.
const props = defineProps<{
  options: Array<{ value: string; label: string; image?: TokenImage | null }>
  label: string
  disabled?: boolean
  art?: boolean
  entityType?: string
}>()
const model = defineModel<string>({ required: true })
const root = ref<HTMLElement | null>(null)

function move(delta: number) {
  const i = props.options.findIndex(o => o.value === model.value)
  const next = props.options[(i + delta + props.options.length) % props.options.length]
  if (!next) return
  model.value = next.value
  nextTick(() => root.value?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus())
}
const tabbable = (value: string, i: number) => model.value === value || (!props.options.some(x => x.value === model.value) && i === 0)
</script>

<template>
  <div ref="root" class="choice-chips" :class="{ art }" role="radiogroup" :aria-label="label" @keydown.left.prevent="move(-1)" @keydown.right.prevent="move(1)">
    <template v-if="art">
      <button
        v-for="(o, i) in options" :key="o.value" type="button" role="radio" class="ui-art-row mini choice-tile"
        :class="{ active: model === o.value }" :aria-checked="model === o.value" :tabindex="tabbable(o.value, i) ? 0 : -1"
        :disabled="disabled" @click="model = o.value"
      >
        <ArtStrip :image="o.image" :entity-type="entityType" />
        <span class="ui-art-text"><span class="ui-art-name">{{ o.label }}</span></span>
      </button>
    </template>
    <template v-else>
      <button
        v-for="(o, i) in options" :key="o.value" type="button" role="radio" class="ui-chip choice"
        :class="{ on: model === o.value }" :aria-checked="model === o.value" :tabindex="tabbable(o.value, i) ? 0 : -1"
        :disabled="disabled" @click="model = o.value"
      >{{ o.label }}</button>
    </template>
  </div>
</template>

<style scoped>
.choice-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.choice { cursor: pointer; background: none; font-size: 13px; padding: 4px 12px; }
.choice:hover:not(:disabled) { color: var(--accent); border-color: var(--accent-border); }
.choice.on { color: var(--accent); border-color: var(--accent); background: var(--accent-bg); }
/* art tiles: art row look and active state from .ui-art-row.mini (assets/css/ui.css) */
.choice-chips.art { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 0 12px; }
</style>
