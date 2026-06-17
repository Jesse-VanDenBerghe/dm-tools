import { readFileSync, readdirSync } from 'fs'
import { join } from 'path'
import matter from 'gray-matter'

export interface TemplateMeta {
  name: string
  description: string
  action?: 'create' | 'update'
  entityType?: string
}

export interface Template {
  id: string
  meta: TemplateMeta
  body: string
}

export function loadTemplate(id: string, promptsDir: string): Template {
  const filePath = join(promptsDir, `${id}.md`)
  const content = readFileSync(filePath, 'utf-8')
  const parsed = matter(content)
  return {
    id,
    meta: parsed.data as TemplateMeta,
    body: parsed.content.trim(),
  }
}

export function listTemplates(promptsDir: string): Array<{ id: string; meta: TemplateMeta }> {
  const files = readdirSync(promptsDir).filter(f => f.endsWith('.md'))
  return files.map(f => {
    const id = f.replace(/\.md$/, '')
    const tpl = loadTemplate(id, promptsDir)
    return { id, meta: tpl.meta }
  })
}

export function populateTemplate(body: string, vars: Record<string, string>): string {
  let result = body
  for (const [key, value] of Object.entries(vars)) {
    result = result.replaceAll(`{{${key}}}`, value)
  }
  return result
}
