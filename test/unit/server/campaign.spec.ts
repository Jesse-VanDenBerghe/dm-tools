import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdirSync, writeFileSync, rmSync } from 'fs'
import { join } from 'path'
import { readCampaignConfig } from '~/server/utils/campaign'

const TEST_VAULT = join(__dirname, '__test-campaign-vault__')

describe('readCampaignConfig', () => {
  beforeEach(() => {
    mkdirSync(join(TEST_VAULT, '_config'), { recursive: true })
  })

  afterEach(() => {
    rmSync(TEST_VAULT, { recursive: true, force: true })
  })

  it('reads campaign.yml', () => {
    writeFileSync(join(TEST_VAULT, '_config', 'campaign.yml'), `
name: "Test Campaign"
description: "A test campaign"
`)
    const config = readCampaignConfig(TEST_VAULT)
    expect(config.name).toBe('Test Campaign')
    expect(config.description).toBe('A test campaign')
  })

  it('returns defaults when file is missing', () => {
    const config = readCampaignConfig(join(TEST_VAULT, 'nonexistent'))
    expect(config.name).toBe('Untitled Campaign')
  })
})
