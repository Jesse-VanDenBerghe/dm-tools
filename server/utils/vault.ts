import { readFile, writeFile, readdir, unlink, mkdir } from 'fs/promises'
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

  entityPath(type: string, slug: string): string {
    const dir = TYPE_DIRS[type]
    if (!dir) throw new Error(`Unknown entity type: ${type}`)
    return join(this.vaultPath, dir, `${slug}.md`)
  }

  private dirPath(type: string): string {
    const dir = TYPE_DIRS[type]
    if (!dir) throw new Error(`Unknown entity type: ${type}`)
    return join(this.vaultPath, dir)
  }

  entityImagePath(type: string, slug: string, filename: string): string {
    const dir = TYPE_DIRS[type]
    if (!dir) throw new Error(`Unknown entity type: ${type}`)
    return join(this.vaultPath, dir, slug, filename)
  }

  async readEntity(type: string, slug: string): Promise<ParsedEntity & { slug: string }> {
    const filePath = this.entityPath(type, slug)
    const content = await readFile(filePath, 'utf-8')
    const parsed = parseFrontmatter(content)
    return { ...parsed, slug }
  }

  async writeEntity(type: string, slug: string, data: Record<string, unknown>, body: string): Promise<void> {
    const filePath = this.entityPath(type, slug)
    const dir = join(filePath, '..')
    if (!existsSync(dir)) {
      await mkdir(dir, { recursive: true })
    }
    const content = serializeFrontmatter(data, body)
    await writeFile(filePath, content, 'utf-8')
  }

  async deleteEntity(type: string, slug: string): Promise<void> {
    const filePath = this.entityPath(type, slug)
    await unlink(filePath)
  }

  async listEntities(type: string): Promise<Array<ParsedEntity & { slug: string }>> {
    const dir = this.dirPath(type)
    if (!existsSync(dir)) return []

    const files = await readdir(dir)
    const mdFiles = files.filter(f => f.endsWith('.md'))

    const entities = await Promise.all(
      mdFiles.map(async (file) => {
        const slug = file.replace(/\.md$/, '')
        return this.readEntity(type, slug)
      })
    )

    return entities
  }

  async attachImage(entityType: string, slug: string, sourcePath: string, filename: string): Promise<void> {
    const typeDir = TYPE_DIRS[entityType]
    if (!typeDir) throw new Error(`Unknown entity type: ${entityType}`)

    const assetDir = join(this.vaultPath, typeDir, slug)
    if (!existsSync(assetDir)) {
      await mkdir(assetDir, { recursive: true })
    }

    copyFileSync(sourcePath, join(assetDir, filename))

    const entity = await this.readEntity(entityType, slug)
    entity.data.image = filename

    const embed = `![${filename}](${slug}/${filename})`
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
