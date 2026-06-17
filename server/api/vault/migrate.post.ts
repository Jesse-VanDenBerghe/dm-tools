import { readFile, writeFile, readdir, rename } from 'fs/promises'
import { existsSync } from 'fs'
import { join } from 'path'
import type { VaultService } from '~/server/utils/vault'
import { parseFrontmatter, serializeFrontmatter } from '~/server/utils/frontmatter'

const TYPE_DIRS: Record<string, string> = {
  npc: 'world/npcs',
  location: 'world/locations',
  faction: 'world/factions',
  item: 'world/items',
  lore: 'world/lore',
  scene: 'world/scenes',
  session: 'sessions',
}

function slugify(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

export default defineEventHandler(async (event) => {
  const vault = event.context.vault as VaultService
  const vaultPath = (vault as any).vaultPath as string
  const migrated: string[] = []
  const skipped: string[] = []

  for (const [, dir] of Object.entries(TYPE_DIRS)) {
    const fullDir = join(vaultPath, dir)
    if (!existsSync(fullDir)) continue

    const files = await readdir(fullDir)
    for (const file of files.filter(f => f.endsWith('.md'))) {
      const filePath = join(fullDir, file)
      const content = await readFile(filePath, 'utf-8')
      const parsed = parseFrontmatter(content)

      const name = String(parsed.data.name ?? '')
      if (!name) {
        skipped.push(`${dir}/${file} (no name in frontmatter)`)
        continue
      }

      const currentBaseName = file.replace(/\.md$/, '')
      const slug = String(parsed.data.slug ?? slugify(currentBaseName))

      if (currentBaseName === name && parsed.data.slug) {
        skipped.push(`${dir}/${file} (already migrated)`)
        continue
      }

      parsed.data.slug = slug
      const newContent = serializeFrontmatter(parsed.data, parsed.body)
      await writeFile(filePath, newContent, 'utf-8')

      if (currentBaseName !== name) {
        const newPath = join(fullDir, `${name}.md`)
        await rename(filePath, newPath)

        const oldImageDir = join(fullDir, currentBaseName)
        const newImageDir = join(fullDir, name)
        if (existsSync(oldImageDir)) {
          await rename(oldImageDir, newImageDir)
        }

        migrated.push(`${dir}/${file} -> ${dir}/${name}.md`)
      } else {
        migrated.push(`${dir}/${file} (added slug to frontmatter)`)
      }
    }
  }

  return { migrated, skipped }
})
