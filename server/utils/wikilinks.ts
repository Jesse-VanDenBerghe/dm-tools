const WIKILINK_RE = /\[\[([^\]]+)\]\]/g

export function isWikiLink(value: string): boolean {
  return /^\[\[[^\]]+\]\]$/.test(value)
}

export function resolveWikiLink(value: string): string {
  const match = value.match(/^\[\[([^\]]+)\]\]$/)
  return match ? match[1] : value
}

export function extractWikiLinks(source: string | Record<string, unknown>): string[] {
  const links: string[] = []

  if (typeof source === 'string') {
    let match: RegExpExecArray | null
    const re = new RegExp(WIKILINK_RE.source, 'g')
    while ((match = re.exec(source)) !== null) {
      links.push(match[1])
    }
    return links
  }

  for (const value of Object.values(source)) {
    if (typeof value === 'string' && isWikiLink(value)) {
      links.push(resolveWikiLink(value))
    } else if (Array.isArray(value)) {
      for (const item of value) {
        if (typeof item === 'string' && isWikiLink(item)) {
          links.push(resolveWikiLink(item))
        }
      }
    }
  }

  return links
}
