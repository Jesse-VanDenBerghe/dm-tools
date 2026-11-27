<script setup lang="ts">
import { Marked, type TokenizerExtension, type RendererExtension } from 'marked'
import { markdownTableRenderer } from '~/utils/markdown'

const props = defineProps<{
  text: string
}>()

const api = useApi()
const slideOver = useSlideOver()

const ENTITY_COLORS: Record<string, string> = {
  npc: 'var(--entity-npc)',
  location: 'var(--entity-location)',
  faction: 'var(--entity-faction)',
  item: 'var(--entity-item)',
  lore: 'var(--entity-lore)',
  scene: 'var(--entity-scene)',
  adversary: 'var(--entity-adversary)',
  environment: 'var(--entity-environment)',
  gmnote: 'var(--entity-gmnote)',
}

const resolvedEntities = ref<Record<string, { entityType: string; slug: string }>>({})

const wikilinkExtension: TokenizerExtension & RendererExtension = {
  name: 'wikilink',
  level: 'inline',
  start(src) { return src.indexOf('[[') },
  tokenizer(src) {
    const match = /^\[\[([^\]]+)\]\]/.exec(src)
    if (!match) return undefined
    const inner = match[1]
    const pipeIndex = inner.indexOf('|')
    return {
      type: 'wikilink',
      raw: match[0],
      slug: pipeIndex >= 0 ? inner.slice(0, pipeIndex) : inner,
      display: pipeIndex >= 0 ? inner.slice(pipeIndex + 1) : inner,
    }
  },
  renderer(token) {
    const slug = (token as any).slug as string
    const display = (token as any).display as string
    const escaped = slug.replace(/"/g, '&quot;')
    return `<a class="wikilink" data-slug="${escaped}" role="button" tabindex="0">${display}</a>`
  },
}

const md = new Marked({ breaks: false, gfm: true, extensions: [wikilinkExtension], renderer: markdownTableRenderer })

const renderedHtml = computed(() => md.parse(props.text) as string)

const container = ref<HTMLElement>()

function extractUnresolvedNames(): string[] {
  if (!container.value) return []
  return Array.from(container.value.querySelectorAll('.wikilink[data-slug]'))
    .map(el => el.getAttribute('data-slug')!)
    .filter(name => !(name in resolvedEntities.value))
}

async function resolveAndColor() {
  const names = extractUnresolvedNames()
  for (const name of names) {
    try {
      const resolved = await api.get<{ entityType: string; slug: string }>(`/api/vault/resolve/${encodeURIComponent(name)}`)
      resolvedEntities.value[name] = resolved
    } catch {
      resolvedEntities.value[name] = { entityType: '', slug: '' }
    }
  }
  applyColors()
}

function applyColors() {
  if (!container.value) return
  for (const el of container.value.querySelectorAll('.wikilink[data-slug]')) {
    const name = el.getAttribute('data-slug')!
    const resolved = resolvedEntities.value[name]
    const color = ENTITY_COLORS[resolved?.entityType] ?? 'var(--accent)'
    ;(el as HTMLElement).style.color = color
    ;(el as HTMLElement).style.textDecorationColor = color
  }
}

onMounted(() => resolveAndColor())
watch(renderedHtml, () => nextTick(resolveAndColor))

async function openLink(name: string) {
  const cached = resolvedEntities.value[name]
  if (cached?.entityType) {
    slideOver.open(cached.entityType, cached.slug)
  } else {
    try {
      const resolved = await api.get<{ entityType: string; slug: string }>(`/api/vault/resolve/${encodeURIComponent(name)}`)
      resolvedEntities.value[name] = resolved
      slideOver.open(resolved.entityType, resolved.slug)
    } catch {}
  }
}

function handleClick(e: MouseEvent) {
  const target = (e.target as HTMLElement).closest('.wikilink')
  if (!target) return
  e.preventDefault()
  const name = target.getAttribute('data-slug')
  if (name) openLink(name)
}
</script>

<template>
  <div ref="container" class="wikilink-body" v-html="renderedHtml" @click="handleClick" @keydown.enter="handleClick" />
</template>

<style scoped>
.wikilink-body :deep(p) { margin: 0 0 8px; }
.wikilink-body :deep(p:last-child) { margin-bottom: 0; }
.wikilink-body :deep(strong) { color: var(--text-primary); font-weight: 600; }
.wikilink-body :deep(em) { color: var(--text-secondary); }
.wikilink-body :deep(h1),
.wikilink-body :deep(h2),
.wikilink-body :deep(h3),
.wikilink-body :deep(h4) {
  margin: 14px 0 6px; color: var(--text-primary); font-family: var(--font-display); font-weight: 400;
}
.wikilink-body :deep(h1) { font-size: 19px; }
.wikilink-body :deep(h2) { font-size: 16px; color: var(--accent); }
.wikilink-body :deep(h3) { font-size: 14px; color: var(--accent); }
.wikilink-body :deep(h4) { font-size: 13px; font-family: var(--font-body); font-weight: 600; }
.wikilink-body :deep(ul), .wikilink-body :deep(ol) {
  margin: 2px 0 8px; padding-left: 22px;
}
.wikilink-body :deep(li) { margin-bottom: 2px; }
.wikilink-body :deep(li p) { margin: 0; }
.wikilink-body :deep(li::marker) { color: var(--text-muted); }
.wikilink-body :deep(code) {
  background: var(--bg-tertiary); padding: 1px 5px; border-radius: 3px;
  font-size: 12px; color: var(--accent);
}
.wikilink-body :deep(pre) {
  background: var(--bg-tertiary); padding: 12px 14px; border-radius: var(--radius-md);
  margin: 8px 0; overflow-x: auto;
}
.wikilink-body :deep(pre code) { background: none; padding: 0; }
.wikilink-body :deep(hr) {
  border: none; height: 1px; margin: 14px 0; background: linear-gradient(90deg, var(--accent-line), transparent 80%);
}
.wikilink-body :deep(blockquote) {
  border-left: 2px solid var(--accent-line-strong); margin: 8px 0; padding: 3px 12px;
  color: var(--text-secondary); font-style: italic;
}
.wikilink-body :deep(.wikilink) {
  color: var(--accent); cursor: pointer; text-decoration: underline;
  text-decoration-style: dotted; text-underline-offset: 2px;
}
.wikilink-body :deep(.wikilink:hover) { text-decoration-style: solid; }
</style>
