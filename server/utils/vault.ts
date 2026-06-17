import { readFile, writeFile, readdir, unlink, mkdir, rename } from 'fs/promises'
import { existsSync, copyFileSync } from 'fs'
import { join } from 'path'
import { parseFrontmatter, serializeFrontmatter, type ParsedEntity } from './frontmatter'

const TYPE_DIRS: Record<string, string> = {
  npc: 'world/npcs',
  location: 'world/locations',
  faction: 'world/factions',
  item: 'world/items',
  lore: 'world/lore',
  scene: 'world/scenes',
  session: 'sessions',
}

const ENTITY_TYPES = Object.keys(TYPE_DIRS)

export class VaultService {
  constructor(private vaultPath: string) {}

  private entityPathByName(type: string, name: string): string {
    const dir = TYPE_DIRS[type]
    if (!dir) throw new Error(`Unknown entity type: ${type}`)
    return join(this.vaultPath, dir, `${name}.md`)
  }

  private dirPath(type: string): string {
    const dir = TYPE_DIRS[type]
    if (!dir) throw new Error(`Unknown entity type: ${type}`)
    return join(this.vaultPath, dir)
  }

  entityImagePath(type: string, name: string, filename: string): string {
    const dir = TYPE_DIRS[type]
    if (!dir) throw new Error(`Unknown entity type: ${type}`)
    return join(this.vaultPath, dir, name, filename)
  }

  private async findBySlug(type: string, slug: string): Promise<{ filePath: string; name: string } | null> {
    const dir = this.dirPath(type)
    if (!existsSync(dir)) return null

    const files = await readdir(dir)
    const mdFiles = files.filter(f => f.endsWith('.md'))

    for (const file of mdFiles) {
      const filePath = join(dir, file)
      const content = await readFile(filePath, 'utf-8')
      const parsed = parseFrontmatter(content)
      if (parsed.data.slug === slug) {
        const name = file.replace(/\.md$/, '')
        return { filePath, name }
      }
    }

    return null
  }

  async readEntityByName(type: string, name: string): Promise<ParsedEntity & { slug: string }> {
    const filePath = this.entityPathByName(type, name)
    const content = await readFile(filePath, 'utf-8')
    const parsed = parseFrontmatter(content)
    const slug = (parsed.data.slug as string) ?? name
    return { ...parsed, slug }
  }

  async readEntity(type: string, slug: string): Promise<ParsedEntity & { slug: string }> {
    const found = await this.findBySlug(type, slug)
    if (!found) throw new Error(`Entity not found: ${type}/${slug}`)
    const content = await readFile(found.filePath, 'utf-8')
    const parsed = parseFrontmatter(content)
    return { ...parsed, slug }
  }

  async writeEntity(type: string, slug: string, data: Record<string, unknown>, body: string): Promise<void> {
    data.slug = slug
    const name = data.name as string
    if (!name) throw new Error('Entity data must include a name')

    const filePath = this.entityPathByName(type, name)
    const dir = join(filePath, '..')
    if (!existsSync(dir)) {
      await mkdir(dir, { recursive: true })
    }

    // Check if an existing file with this slug has a different name
    const existing = await this.findBySlug(type, slug)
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

    const content = serializeFrontmatter(data, body)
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
        const slug = (parsed.data.slug as string) ?? file.replace(/\.md$/, '')
        return { ...parsed, slug }
      })
    )

    return entities
  }

  async attachImage(entityType: string, slug: string, sourcePath: string, filename: string): Promise<void> {
    const typeDir = TYPE_DIRS[entityType]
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

  async search(query: string): Promise<Array<ParsedEntity & { slug: string; entityType: string }>> {
    const q = query.toLowerCase()
    const results: Array<ParsedEntity & { slug: string; entityType: string }> = []

    for (const type of ENTITY_TYPES) {
      const entities = await this.listEntities(type)
      for (const entity of entities) {
        const name = String(entity.data.name ?? '').toLowerCase()
        const tags = (entity.data.tags as string[] ?? []).map(t => t.toLowerCase())
        if (name.includes(q) || tags.some(t => t.includes(q))) {
          results.push({ ...entity, entityType: type })
        }
      }
    }

    return results
  }
}
