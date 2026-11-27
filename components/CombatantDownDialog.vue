<script setup lang="ts">
import { Skull, X } from '@lucide/vue'

// Shown when a combatant drops to 0 HP; the optional flavor goes into the timeline's "is down" entry.
const props = defineProps<{ name: string; isPlayer: boolean; pending?: boolean }>()
const emit = defineEmits<{ save: [flavor: string]; close: [] }>()
const flavor = ref('')
const input = ref<HTMLTextAreaElement | null>(null)
onMounted(() => nextTick(() => input.value?.focus()))
const save = () => emit('save', flavor.value.trim())
</script>

<template>
  <Teleport to="body">
    <div class="ui-dialog-backdrop under-toasts" @click.self="emit('close')">
      <div class="ui-dialog narrow" role="dialog" aria-modal="true" :aria-label="`${name} is down`" @keydown.esc="emit('close')">
        <div class="ui-dialog-head">
          <div>
            <span class="ui-label ui-label-accent"><Skull :size="12" /> Down</span>
            <h2 class="ui-dialog-title">{{ name }} is down</h2>
          </div>
          <button class="ui-dialog-close" aria-label="Close" @click="emit('close')"><X :size="16" /></button>
        </div>
        <p v-if="isPlayer" class="ui-help">{{ props.name }} marked their last Hit Point and must make a death move.</p>
        <label class="ui-field">
          <span class="ui-label">How it happened <span class="ui-help">optional, kept in the timeline</span></span>
          <textarea ref="input" v-model="flavor" class="ui-writing" rows="3" placeholder="The seax finds the gap in the mail…" :disabled="pending" @keydown.enter.meta.prevent="save" @keydown.enter.ctrl.prevent="save" />
        </label>
        <footer class="ui-dialog-foot">
          <button type="button" class="ui-text-btn" :disabled="pending" @click="emit('close')">Skip</button>
          <button type="button" class="ui-btn-outline" :disabled="pending || !flavor.trim()" @click="save">Add to timeline</button>
        </footer>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.ui-label :deep(svg) { vertical-align: -1px; }
.ui-field .ui-help { margin-left: 6px; text-transform: none; letter-spacing: 0; }
</style>
