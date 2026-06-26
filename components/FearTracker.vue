<script setup lang="ts">
const props = defineProps<{
  fear: number
}>()

const emit = defineEmits<{
  'update-fear': [value: number]
}>()

const MAX_FEAR = 12

function handlePipClick(index: number) {
  if (index < props.fear) {
    // Active pip clicked: spend fear from right (decrement)
    emit('update-fear', props.fear - 1)
  } else {
    // Empty slot clicked: fill up to this slot
    emit('update-fear', index + 1)
  }
}

function ambientOpacity(fear: number): number {
  return Math.min(fear / MAX_FEAR, 1)
}
</script>

<template>
  <div class="fear-tracker">
    <span class="fear-label">Fear</span>
    <div
      class="fear-pips"
      :style="{ '--ambient-opacity': ambientOpacity(fear) }"
    >
      <button
        v-for="i in MAX_FEAR"
        :key="i"
        class="fear-pip"
        :class="i <= fear ? 'active' : 'empty'"
        :style="i <= fear ? { animationDelay: `${(i - 1) * 0.15}s` } : {}"
        :aria-label="i <= fear ? `Spend fear (remove pip ${i})` : `Add fear to ${i}`"
        @click="handlePipClick(i - 1)"
      />
    </div>
  </div>
</template>

<style scoped>
.fear-tracker {
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 12px;
  padding: 8px 0;
  position: relative;
}

.fear-label {
  font-family: var(--font-body);
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: 1.5px;
  color: var(--text-muted);
  white-space: nowrap;
  user-select: none;
}

.fear-pips {
  display: flex;
  flex-direction: row;
  gap: 6px;
  position: relative;
  z-index: 1;
}

/* Ambient glow behind the row, intensifies with Fear count */
.fear-pips::before {
  content: '';
  position: absolute;
  inset: -8px -12px;
  border-radius: 16px;
  background: radial-gradient(
    ellipse at center,
    rgba(200, 80, 96, 0.18) 0%,
    rgba(200, 80, 96, 0) 70%
  );
  opacity: var(--ambient-opacity, 0);
  transition: opacity var(--transition-slow, 0.3s ease);
  z-index: -1;
  pointer-events: none;
}

.fear-pip {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  cursor: pointer;
  border: none;
  padding: 0;
  flex-shrink: 0;
  transition:
    opacity var(--transition-base, 0.2s ease),
    transform var(--transition-base, 0.2s ease),
    filter var(--transition-base, 0.2s ease);
}

.fear-pip.active {
  background: var(--red);
  box-shadow: 0 0 4px 1px rgba(200, 80, 96, 0.4);
  animation: fear-pulse 2s ease-in-out infinite alternate;
}

.fear-pip.active:hover {
  filter: brightness(1.3);
  transform: scale(1.15);
}

.fear-pip.empty {
  background: transparent;
  border: 1px solid var(--border);
  opacity: 0.5;
}

.fear-pip.empty:hover {
  border-color: var(--red);
  opacity: 0.8;
  transform: scale(1.1);
}

@keyframes fear-pulse {
  from {
    box-shadow: 0 0 4px 1px rgba(200, 80, 96, 0.4);
  }
  to {
    box-shadow: 0 0 8px 3px rgba(200, 80, 96, 0.6);
  }
}
</style>
