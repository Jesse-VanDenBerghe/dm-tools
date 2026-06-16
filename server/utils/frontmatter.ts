import matter from 'gray-matter'

export interface ParsedEntity {
  data: Record<string, unknown>
  body: string
}

export function parseFrontmatter(content: string): ParsedEntity {
  const { data, content: body } = matter(content)
  return { data, body: body.trimStart() }
}

export function serializeFrontmatter(data: Record<string, unknown>, body: string): string {
  return matter.stringify(body.startsWith('\n') ? body : `\n${body}`, data)
}
