import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { createAppDatabase, type AppDatabase } from '~/server/utils/appDb'

describe('AppDatabase', () => {
  let db: AppDatabase

  beforeEach(() => {
    db = createAppDatabase(':memory:')
  })

  afterEach(() => {
    db.close()
  })

  describe('settings', () => {
    it('returns undefined for missing key', () => {
      expect(db.getSetting('nonexistent')).toBeUndefined()
    })

    it('sets and gets a setting', () => {
      db.setSetting('vault_path', '/home/user/vault')
      expect(db.getSetting('vault_path')).toBe('/home/user/vault')
    })

    it('overwrites existing setting', () => {
      db.setSetting('vault_path', '/old/path')
      db.setSetting('vault_path', '/new/path')
      expect(db.getSetting('vault_path')).toBe('/new/path')
    })

    it('deletes a setting', () => {
      db.setSetting('vault_path', '/some/path')
      db.deleteSetting('vault_path')
      expect(db.getSetting('vault_path')).toBeUndefined()
    })
  })

  describe('campaigns', () => {
    it('creates a campaign', () => {
      const campaign = db.createCampaign({ name: 'Curse of Strahd', slug: 'curse-of-strahd', vaultSubPath: 'curse-of-strahd' })
      expect(campaign.id).toBeDefined()
      expect(campaign.name).toBe('Curse of Strahd')
      expect(campaign.slug).toBe('curse-of-strahd')
      expect(campaign.vaultSubPath).toBe('curse-of-strahd')
    })

    it('gets a campaign by id', () => {
      const created = db.createCampaign({ name: 'Test', slug: 'test', vaultSubPath: 'test' })
      const fetched = db.getCampaign(created.id)
      expect(fetched).toBeDefined()
      expect(fetched!.name).toBe('Test')
    })

    it('gets a campaign by slug', () => {
      db.createCampaign({ name: 'Test', slug: 'my-slug', vaultSubPath: 'my-slug' })
      const fetched = db.getCampaignBySlug('my-slug')
      expect(fetched).toBeDefined()
      expect(fetched!.slug).toBe('my-slug')
    })

    it('returns undefined for missing campaign', () => {
      expect(db.getCampaign(999)).toBeUndefined()
      expect(db.getCampaignBySlug('nope')).toBeUndefined()
    })

    it('lists campaigns', () => {
      db.createCampaign({ name: 'A', slug: 'a', vaultSubPath: 'a' })
      db.createCampaign({ name: 'B', slug: 'b', vaultSubPath: 'b' })
      const list = db.listCampaigns()
      expect(list).toHaveLength(2)
    })

    it('updates a campaign name', () => {
      const campaign = db.createCampaign({ name: 'Old', slug: 'test', vaultSubPath: 'test' })
      db.updateCampaign(campaign.id, { name: 'New' })
      expect(db.getCampaign(campaign.id)!.name).toBe('New')
    })

    it('updates a campaign vaultSubPath', () => {
      const campaign = db.createCampaign({ name: 'Test', slug: 'test', vaultSubPath: 'old-path' })
      db.updateCampaign(campaign.id, { vaultSubPath: 'new-path' })
      expect(db.getCampaign(campaign.id)!.vaultSubPath).toBe('new-path')
    })

    it('deletes a campaign', () => {
      const campaign = db.createCampaign({ name: 'Test', slug: 'test', vaultSubPath: 'test' })
      db.deleteCampaign(campaign.id)
      expect(db.getCampaign(campaign.id)).toBeUndefined()
    })

    it('enforces unique slug', () => {
      db.createCampaign({ name: 'A', slug: 'same', vaultSubPath: 'a' })
      expect(() => db.createCampaign({ name: 'B', slug: 'same', vaultSubPath: 'b' })).toThrow()
    })
  })
})
