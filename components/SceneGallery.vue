<script setup lang="ts">
import { ImagePlus, X, MonitorUp } from '@lucide/vue'

// edit: add, reorder (first image = cover), remove. run: tap an image to show it on the table.
const props = defineProps<{ slug: string; mode: 'edit' | 'run' }>()

interface Img { id: number; url: string; shown: boolean }
const images = ref<Img[]>([])
const over = ref(false)
const busy = ref(false)
const error = ref('')
const input = ref<HTMLInputElement>()
const dragId = ref<number | null>(null)
const base = () => `/api/table/scene-images/${encodeURIComponent(props.slug)}`

const onTable = computed(() => images.value.find(i => i.shown) ?? images.value[0])

async function load() {
  try { images.value = await $fetch<Img[]>(base()) } catch { images.value = [] }
}
onMounted(load)
watch(() => props.slug, load)

function failure(e: unknown, fallback: string) {
  const err = e as { data?: { statusMessage?: string }; statusCode?: number; message?: string }
  return err.data?.statusMessage ?? (err.statusCode ? `${fallback} (${err.statusCode})` : err.message ?? fallback)
}

async function upload(files?: FileList | null) {
  if (!files?.length) return
  busy.value = true
  error.value = ''
  try {
    for (const file of Array.from(files)) {
      const body = new FormData()
      body.append('ownerType', 'scene')
      body.append('ownerRef', props.slug)
      body.append('file', file)
      await $fetch('/api/table/images', { method: 'POST', body })
    }
  } catch (e) { error.value = failure(e, 'Upload failed') }
  finally { busy.value = false; await load() }
}

async function remove(id: number) {
  error.value = ''
  try { await $fetch(base(), { method: 'DELETE', query: { id } }); await load() }
  catch (e) { error.value = failure(e, 'Remove failed') }
}

async function show(id: number) {
  error.value = ''
  try { await $fetch(base(), { method: 'PATCH', body: { shown: id } }); await load() }
  catch (e) { error.value = failure(e, 'Could not show image') }
}

async function dropOn(targetId: number) {
  const from = dragId.value
  dragId.value = null
  if (from === null || from === targetId) return
  const ids = images.value.map(i => i.id).filter(id => id !== from)
  ids.splice(ids.indexOf(targetId), 0, from)
  images.value = ids.map(id => images.value.find(i => i.id === id)!)
  try { await $fetch(base(), { method: 'PATCH', body: { order: ids } }) }
  catch (e) { error.value = failure(e, 'Reorder failed'); await load() }
}

function onPick(e: Event) {
  const el = e.target as HTMLInputElement
  upload(el.files).then(() => { el.value = '' })
}
</script>

<template>
  <div v-if="mode === 'edit' || images.length" class="sg">
    <span class="sg-label">{{ mode === 'edit' ? 'Table images' : 'On the table' }}</span>
    <div class="sg-strip">
      <div
        v-for="(img, i) in images" :key="img.id" class="sg-item"
        :class="{ live: mode === 'run' && img.id === onTable?.id, dragging: dragId === img.id }"
        :draggable="mode === 'edit'"
        @dragstart="dragId = img.id" @dragend="dragId = null"
        @dragover.prevent @drop.prevent.stop="dropOn(img.id)"
      >
        <button
          v-if="mode === 'run'" class="sg-thumb" :title="img.id === onTable?.id ? 'Showing on the table' : 'Show on the table'"
          :aria-pressed="img.id === onTable?.id" @click="show(img.id)"
        >
          <img :src="img.url" alt="" />
          <MonitorUp v-if="img.id === onTable?.id" :size="12" class="sg-live-icon" />
        </button>
        <template v-else>
          <img :src="img.url" alt="" class="sg-thumb" />
          <span v-if="i === 0" class="sg-cover">Cover</span>
          <button class="sg-remove" title="Remove image" @click="remove(img.id)"><X :size="12" /></button>
        </template>
      </div>
      <div
        v-if="mode === 'edit'" class="sg-add" :class="{ over }" role="button" tabindex="0"
        @click="input?.click()" @keydown.enter="input?.click()" @keydown.space.prevent="input?.click()"
        @dragover.prevent="over = dragId === null" @dragleave="over = false"
        @drop.prevent="over = false; dragId === null && upload($event.dataTransfer?.files)"
      >
        <ImagePlus :size="16" />
        <span>{{ busy ? 'Uploading...' : 'Add images' }}</span>
        <input ref="input" type="file" accept="image/png,image/jpeg,image/webp" multiple hidden @change="onPick" />
      </div>
    </div>
    <span v-if="mode === 'edit' && images.length > 1" class="sg-hint">Drag to reorder. The first image is the cover and opens the scene on the table.</span>
    <span v-if="error" class="sg-error">{{ error }}</span>
  </div>
</template>

<style scoped>
.sg { display: flex; flex-direction: column; gap: 8px; }
.sg-label { font-size: 12px; color: var(--text-secondary); text-transform: uppercase; letter-spacing: 0.3px; }
.sg-strip { display: flex; flex-wrap: wrap; gap: 10px; align-items: stretch; }
.sg-item { position: relative; width: clamp(96px, 10vw, 150px); aspect-ratio: 16 / 9; }
.sg-item.dragging { opacity: 0.4; }
.sg-item[draggable="true"] { cursor: grab; }
.sg-thumb {
  width: 100%; height: 100%; object-fit: cover; display: block; padding: 0; border: none;
  border-radius: var(--radius-sm, 4px); overflow: hidden; background: none; cursor: inherit;
}
button.sg-thumb { cursor: pointer; outline: 2px solid transparent; outline-offset: 2px; transition: outline-color var(--transition-fast); }
button.sg-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; opacity: 0.6; transition: opacity var(--transition-fast); }
button.sg-thumb:hover img { opacity: 0.9; }
.sg-item.live button.sg-thumb { outline-color: var(--accent); }
.sg-item.live button.sg-thumb img { opacity: 1; }
.sg-live-icon { position: absolute; top: 4px; right: 4px; color: var(--accent); filter: drop-shadow(0 0 2px #000); }
.sg-cover {
  position: absolute; left: 4px; bottom: 4px; font-size: 9px; text-transform: uppercase; letter-spacing: 0.8px;
  color: var(--accent); text-shadow: 0 0 3px #000;
}
.sg-remove {
  position: absolute; top: 3px; right: 3px; background: rgba(0, 0, 0, 0.55); border: none; border-radius: 50%;
  color: var(--text-primary); padding: 2px; cursor: pointer; display: flex; opacity: 0; transition: opacity var(--transition-fast);
}
.sg-item:hover .sg-remove, .sg-remove:focus-visible { opacity: 1; }
.sg-remove:hover { color: var(--red); }
.sg-add {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px; cursor: pointer;
  min-width: clamp(96px, 10vw, 150px); padding: 0 14px; color: var(--text-muted); font-size: 12px;
  border: 1px dashed var(--accent-border); border-radius: var(--radius-lg, 6px);
  transition: border-color var(--transition-fast), background var(--transition-fast), color var(--transition-fast);
}
.sg-add:hover, .sg-add.over { border-color: var(--accent); color: var(--accent); background: var(--accent-bg); }
.sg-hint { font-size: 11px; color: var(--text-muted); }
.sg-error { color: var(--red); font-size: 12px; }
</style>
