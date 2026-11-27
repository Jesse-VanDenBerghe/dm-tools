export interface SearchMatch {
  /** 'name', 'tags', 'body' or the frontmatter key that matched */
  field: string
  /** text around the hit, trimmed with ellipses */
  snippet: string
  /** 0 = name, 1 = tags/metadata, 2 = body; lower ranks first */
  rank: number
}

const RADIUS = 70

/** Markdown body as plain prose: wikilinks become their label, formatting marks go. */
export function plainText(markdown: string): string {
  return markdown
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/[#*_`>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function snippet(text: string, index: number, length: number): string {
  let start = Math.max(0, index - RADIUS)
  let end = Math.min(text.length, index + length + RADIUS)
  // move the cuts to word boundaries so the snippet doesn't start or end mid-word
  if (start > 0) {
    const space = text.indexOf(' ', start)
    if (space !== -1 && space < index) start = space + 1
  }
  if (end < text.length) {
    const space = text.lastIndexOf(' ', end)
    if (space > index + length) end = space
  }
  return `${start > 0 ? '… ' : ''}${text.slice(start, end)}${end < text.length ? ' …' : ''}`
}

/** Where `query` hits this entity, or null. Checks name, then tags, then other fields, then the body. */
export function findMatch(entity: { slug: string; data: Record<string, unknown>; body: string }, query: string): SearchMatch | null {
  const q = query.trim().toLowerCase()
  if (!q) return null
  const name = String(entity.data.name ?? entity.slug)
  if (name.toLowerCase().includes(q) || entity.slug.toLowerCase().includes(q)) return { field: 'name', snippet: name, rank: 0 }

  const tags = Array.isArray(entity.data.tags) ? entity.data.tags.map(String) : []
  const tag = tags.find(t => t.toLowerCase().includes(q))
  if (tag) return { field: 'tags', snippet: tags.join(', '), rank: 1 }

  for (const [key, value] of Object.entries(entity.data)) {
    if (key === 'name' || (typeof value !== 'string' && typeof value !== 'number')) continue
    const text = String(value)
    const i = text.toLowerCase().indexOf(q)
    if (i !== -1) return { field: key, snippet: snippet(text, i, q.length), rank: 1 }
  }

  for (const text of [plainText(entity.body), entity.body]) {
    const i = text.toLowerCase().indexOf(q)
    if (i !== -1) return { field: 'body', snippet: snippet(text, i, q.length), rank: 2 }
  }
  return null
}

/** Splits text into plain and matching parts for highlighting without v-html. */
export function highlightParts(text: string, query: string): Array<{ text: string; hit: boolean }> {
  const q = query.trim().toLowerCase()
  if (!q) return [{ text, hit: false }]
  const parts: Array<{ text: string; hit: boolean }> = []
  const lower = text.toLowerCase()
  let from = 0
  for (let i = lower.indexOf(q); i !== -1; i = lower.indexOf(q, i + q.length)) {
    if (i > from) parts.push({ text: text.slice(from, i), hit: false })
    parts.push({ text: text.slice(i, i + q.length), hit: true })
    from = i + q.length
  }
  if (from < text.length) parts.push({ text: text.slice(from), hit: false })
  return parts
}
