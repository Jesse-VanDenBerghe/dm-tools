import { readFile, writeFile, readdir, unlink, mkdir, rename } from 'fs/promises'
import { existsSync, copyFileSync } from 'fs'
import { join } from 'path'
import { parseFrontmatter, serializeFrontmatter, type ParsedEntity } from './frontmatter'
import { DEFAULT_ENTITY_PATHS, ENTITY_TYPES } from './entityTypes'
import { NPC_STAT_FIELDS } from '~/utils/encounter'
import { validateEncounterTemplate, validateNpcStatBlock, validateSceneAttachments } from './encounterValidation'

export class VaultService {
  private typeDirs: Record<string, string>

  constructor(private vaultPath: string, typeOverrides?: Record<string, string>) {
    this.typeDirs = { ...DEFAULT_ENTITY_PATHS, ...typeOverrides }
  }

  private entityPathByName(type: string, name: string): string {
    const dir = this.typeDirs[type]
    if (!dir) throw new Error(`Unknown entity type: ${type}`)
    return join(this.vaultPath, dir, `${name}.md`)
  }

  private dirPath(type: string): string {
    const dir = this.typeDirs[type]
    if (!dir) throw new Error(`Unknown entity type: ${type}`)
    return join(this.vaultPath, dir)
  }

  entityImagePath(type: string, name: string, filename: string): string {
    const dir = this.typeDirs[type]
    if (!dir) throw new Error(`Unknown entity type: ${type}`)
    return join(this.vaultPath, dir, name, filename)
  }

  getTypeDir(type: string): string {
    return this.typeDirs[type] ?? type
  }

  private async findBySlug(type: string, slug: string): Promise<{ filePath: string; name: string } | null> {
    const dir = this.dirPath(type)
    if (!existsSync(dir)) return null

    const files = await readdir(dir)
    const mdFiles = files.filter(f => f.endsWith('.md'))

    for (const file of mdFiles) {
      const filePath = join(dir, file)
      const name = file.replace(/\.md$/, '')
      const content = await readFile(filePath, 'utf-8')
      const parsed = parseFrontmatter(content)
      const fileSlug = (parsed.data.slug as string) ?? name
      if (fileSlug === slug) {
        return { filePath, name }
      }
    }

    return null
  }

  async readEntityByName(type: string, name: string): Promise<ParsedEntity & { slug: string }> {
    const filePath = this.entityPathByName(type, name)
    const content = await readFile(filePath, 'utf-8')
    const parsed = parseFrontmatter(content)
    if (!parsed.data.name) parsed.data.name = name
    const slug = (parsed.data.slug as string) ?? name
    return { ...parsed, slug }
  }

  async readEntity(type: string, slug: string): Promise<ParsedEntity & { slug: string }> {
    const found = await this.findBySlug(type, slug)
    if (!found) throw new Error(`Entity not found: ${type}/${slug}`)
    const content = await readFile(found.filePath, 'utf-8')
    const parsed = parseFrontmatter(content)
    if (!parsed.data.name) parsed.data.name = found.name
    return { ...parsed, slug }
  }

  async writeEntity(type: string, slug: string, data: Record<string, unknown>, body?: string): Promise<void> {
    if (type === 'scene') await validateSceneAttachments(this, data)
    const existing = await this.findBySlug(type, slug)
    // Only a write that touches the stat block validates it; story edits must not fail on a stored one.
    const writesStats = type === 'npc' && Object.keys(data).some(key => key !== 'role' && NPC_STAT_FIELDS.has(key))
    if (existing) {
      const previous = await this.readEntity(type, slug)
      data = { ...previous.data, ...data }
      body ??= previous.body
    }
    data.slug = slug
    validateEncounterTemplate(type, data)
    if (writesStats) {
      const { actions, attackFearCost } = validateNpcStatBlock(data)
      if (actions !== undefined) data.actions = actions
      data.attackFearCost = attackFearCost
    }
    const name = data.name as string
    if (!name) throw new Error('Entity data must include a name')

    const filePath = this.entityPathByName(type, name)
    const dir = join(filePath, '..')
    if (!existsSync(dir)) {
      await mkdir(dir, { recursive: true })
    }

    // Check if an existing file with this slug has a different name
    if (existing && existing.name !== name) {
      // Delete the old file
      await unlink(existing.filePath)

      // Rename image directory if it exists
      const oldImageDir = join(this.dirPath(type), existing.name)
      const newImageDir = join(this.dirPath(type), name)
      if (existsSync(oldImageDir)) {
        await rename(oldImageDir, newImageDir)
      }
    }

    const content = serializeFrontmatter(data, body ?? '')
    await writeFile(filePath, content, 'utf-8')
  }

  async deleteEntity(type: string, slug: string): Promise<void> {
    const found = await this.findBySlug(type, slug)
    if (!found) throw new Error(`Entity not found: ${type}/${slug}`)
    await unlink(found.filePath)
  }

  async listEntities(type: string): Promise<Array<ParsedEntity & { slug: string }>> {
    const dir = this.dirPath(type)
    if (!existsSync(dir)) return []

    const files = await readdir(dir)
    const mdFiles = files.filter(f => f.endsWith('.md'))

    const entities = await Promise.all(
      mdFiles.map(async (file) => {
        const filePath = join(dir, file)
        const content = await readFile(filePath, 'utf-8')
        const parsed = parseFrontmatter(content)
        const nameFromFile = file.replace(/\.md$/, '')
        if (!parsed.data.name) parsed.data.name = nameFromFile
        const slug = (parsed.data.slug as string) ?? nameFromFile
        return { ...parsed, slug }
      })
    )

    return entities
  }

  async attachImage(entityType: string, slug: string, sourcePath: string, filename: string): Promise<void> {
    const typeDir = this.typeDirs[entityType]
    if (!typeDir) throw new Error(`Unknown entity type: ${entityType}`)

    const found = await this.findBySlug(entityType, slug)
    if (!found) throw new Error(`Entity not found: ${entityType}/${slug}`)

    const name = found.name
    const assetDir = join(this.vaultPath, typeDir, name)
    if (!existsSync(assetDir)) {
      await mkdir(assetDir, { recursive: true })
    }

    copyFileSync(sourcePath, join(assetDir, filename))

    const entity = await this.readEntity(entityType, slug)
    entity.data.image = filename

    const embed = `![${filename}](${name}/${filename})`
    const body = entity.body.includes(embed)
      ? entity.body
      : (entity.body ? entity.body + '\n\n' + embed : embed)

    await this.writeEntity(entityType, slug, entity.data, body)
  }

  async writeSessionFile(slug: string, frontmatter: Record<string, unknown>, body: string): Promise<void> {
    const sessionsDir = join(this.vaultPath, 'sessions')
    if (!existsSync(sessionsDir)) {
      await mkdir(sessionsDir, { recursive: true })
    }
    const content = serializeFrontmatter(frontmatter, body)
    await writeFile(join(sessionsDir, `${slug}.md`), content, 'utf-8')
  }

  async deleteSessionFile(slug: string): Promise<void> {
    const filePath = join(this.vaultPath, 'sessions', `${slug}.md`)
    await unlink(filePath).catch(() => {})
  }

  async search(query: string): Promise<Array<ParsedEntity & { slug: string; entityType: string }>> {
    const q = query.toLowerCase()
    const results: Array<ParsedEntity & { slug: string; entityType: string }> = []

    for (const type of ENTITY_TYPES) {
      const entities = await this.listEntities(type)
      for (const entity of entities) {
        const name = String(entity.data.name ?? '').toLowerCase()
        const slug = entity.slug.toLowerCase()
        const tags = (entity.data.tags as string[] ?? []).map(t => t.toLowerCase())
        const metadata = Object.values(entity.data)
          .filter(value => typeof value === 'string' || typeof value === 'number')
          .map(value => String(value).toLowerCase())
        const body = entity.body.toLowerCase()
        if (name.includes(q) || slug.includes(q) || tags.some(t => t.includes(q)) || metadata.some(value => value.includes(q)) || body.includes(q)) {
          results.push({ ...entity, entityType: type })
        }
      }
    }

    return results
  }
}
