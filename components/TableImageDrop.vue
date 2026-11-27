<script setup lang="ts">
import { ImagePlus, X } from '@lucide/vue'

const props = withDefaults(defineProps<{ ownerType: string; ownerRef: string; label: string; thumb?: boolean }>(), { thumb: true })
// change: after an upload/remove; filename: whenever the stored image is known or changes (incl. first load)
const emit = defineEmits<{ change: []; filename: [filename: string | null] }>()

const filename = ref<string | null>(null)
const over = ref(false)
const busy = ref(false)
const error = ref('')
const input = ref<HTMLInputElement>()
const query = () => ({ ownerType: props.ownerType, ownerRef: props.ownerRef })

async function load() {
  try { filename.value = (await $fetch<{ filename: string | null }>('/api/table/images', { query: query() })).filename }
  catch { filename.value = null }
}
onMounted(load)
watch(() => [props.ownerType, props.ownerRef], load)
watch(filename, f => emit('filename', f))

async function upload(file?: File) {
  if (!file) return
  busy.value = true
  error.value = ''
  try {
    const body = new FormData()
    body.append('ownerType', props.ownerType)
    body.append('ownerRef', props.ownerRef)
    body.append('file', file)
    filename.value = (await $fetch<{ filename: string }>('/api/table/images', { method: 'POST', body })).filename
    emit('change')
  } catch (e: unknown) {
    const err = e as { data?: { statusMessage?: string }; statusCode?: number; message?: string }
    error.value = err.data?.statusMessage ?? (err.statusCode ? `Upload failed (${err.statusCode})` : err.message ?? 'Upload failed')
  } finally {
    busy.value = false
  }
}

async function remove() {
  error.value = ''
  try {
    await $fetch('/api/table/images', { method: 'DELETE', query: query() })
    filename.value = null
    emit('change')
  } catch { error.value = 'Remove failed' }
}

function onPick(e: Event) {
  const el = e.target as HTMLInputElement
  upload(el.files?.[0])
  el.value = ''
}

function onDrop(e: DragEvent) {
  over.value = false
  upload(e.dataTransfer?.files?.[0])
}
</script>

<template>
  <div class="tid">
    <span class="tid-label ui-label">{{ label }}</span>
    <div
      class="tid-zone" :class="{ over }" role="button" tabindex="0"
      @click="input?.click()" @keydown.enter="input?.click()" @keydown.space.prevent="input?.click()"
      @dragover.prevent="over = true" @dragleave="over = false" @drop.prevent="onDrop"
    >
      <img v-if="filename && thumb" :src="`/api/table/images/${filename}`" class="tid-thumb" alt="" />
      <ImagePlus v-else-if="!filename" :size="16" />
      <span>{{ busy ? 'Uploading...' : filename ? 'Replace' : 'Drop or click to upload' }}</span>
      <input ref="input" type="file" accept="image/png,image/jpeg,image/webp" hidden @change="onPick" />
    </div>
    <button v-if="filename" class="tid-remove" title="Remove image" @click="remove"><X :size="13" /></button>
    <span v-if="error" class="tid-error">{{ error }}</span>
  </div>
</template>

<style scoped>
.tid { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.tid-label { min-width: 130px; } /* text style from .ui-label */
.tid-zone {
  display: inline-flex; align-items: center; gap: 8px; cursor: pointer;
  padding: 4px 12px; color: var(--text-muted); font-size: 12px;
  border: 1px dashed var(--accent-border); border-radius: var(--radius-lg, 6px);
  transition: border-color var(--transition-fast), background var(--transition-fast), color var(--transition-fast);
}
.tid-zone:hover, .tid-zone.over { border-color: var(--accent); color: var(--accent); background: var(--accent-bg); }
.tid-thumb { height: 32px; width: 56px; object-fit: cover; border-radius: 3px; }
.tid-remove { background: none; border: none; color: var(--text-muted); padding: 2px; cursor: pointer; }
.tid-remove:hover { color: var(--red); }
.tid-error { color: var(--red); font-size: 12px; }
</style>
