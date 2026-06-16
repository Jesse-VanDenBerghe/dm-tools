<script setup lang="ts">
const props = defineProps<{
  text: string
}>()

const api = useApi()
const slideOver = useSlideOver()

interface Segment {
  type: 'text' | 'link'
  content: string
  slug?: string
  display?: string
}

const segments = computed<Segment[]>(() => {
  const result: Segment[] = []
  const re = /\[\[([^\]]+)\]\]/g
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = re.exec(props.text)) !== null) {
    if (match.index > lastIndex) {
      result.push({ type: 'text', content: props.text.slice(lastIndex, match.index) })
    }

    const inner = match[1]
    const pipeIndex = inner.indexOf('|')
    const slug = pipeIndex >= 0 ? inner.slice(0, pipeIndex) : inner
    const display = pipeIndex >= 0 ? inner.slice(pipeIndex + 1) : inner

    result.push({ type: 'link', content: match[0], slug, display })
    lastIndex = re.lastIndex
  }

  if (lastIndex < props.text.length) {
    result.push({ type: 'text', content: props.text.slice(lastIndex) })
  }

  return result
})

async function openLink(slug: string) {
  try {
    const resolved = await api.get<{ entityType: string; slug: string }>(`/api/vault/resolve/${slug}`)
    slideOver.open(resolved.entityType, resolved.slug)
  } catch {
    // Entity not found -- ignore
  }
}
</script>

<template>
  <span class="wikilink-body">
    <template v-for="(seg, i) in segments" :key="i">
      <span v-if="seg.type === 'text'">{{ seg.content }}</span>
      <span
        v-else
        class="wikilink"
        role="button"
        tabindex="0"
        @click="openLink(seg.slug!)"
        @keydown.enter="openLink(seg.slug!)"
      >{{ seg.display }}</span>
    </template>
  </span>
</template>

<style scoped>
.wikilink-body { white-space: pre-wrap; }
.wikilink {
  color: var(--accent); cursor: pointer; text-decoration: underline;
  text-decoration-style: dotted; text-underline-offset: 2px;
}
.wikilink:hover { text-decoration-style: solid; }
</style>
