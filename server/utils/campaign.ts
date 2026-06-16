import { readFileSync, existsSync } from 'fs'
import { join } from 'path'
import { parse } from 'yaml'

export interface CampaignConfig {
  name: string
  description: string
}

export function readCampaignConfig(vaultPath: string): CampaignConfig {
  const configPath = join(vaultPath, '_config', 'campaign.yml')

  if (!existsSync(configPath)) {
    return { name: 'Untitled Campaign', description: '' }
  }

  const content = readFileSync(configPath, 'utf-8')
  const parsed = parse(content) ?? {}

  return {
    name: parsed.name ?? 'Untitled Campaign',
    description: parsed.description ?? '',
  }
}
