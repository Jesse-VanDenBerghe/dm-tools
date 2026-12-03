// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { defineComponent, h, reactive, ref, shallowRef, Suspense } from 'vue'
import { useCampaignRegistry } from '~/composables/useCampaignRegistry'
import { createAppDatabase, type AppDatabase } from '~/server/utils/appDb'
import { compileComponent } from '../../utils/component'

describe('shared campaign selection', () => {
  let db: AppDatabase
  let wrapper: VueWrapper
  let reload: ReturnType<typeof vi.fn>
  let api: {
    get: ReturnType<typeof vi.fn>
    post: ReturnType<typeof vi.fn>
    put: ReturnType<typeof vi.fn>
    del: ReturnType<typeof vi.fn>
  }
  let firstId: number
  let secondId: number

  beforeEach(async () => {
    db = createAppDatabase(':memory:')
    db.setSetting('vault_path', '/test-vault')
    firstId = db.createCampaign({ name: 'Emberfall', slug: 'emberfall', vaultSubPath: 'emberfall' }).id
    secondId = db.createCampaign({ name: 'Northreach', slug: 'northreach', vaultSubPath: 'northreach' }).id
    db.setSetting('active_campaign_id', String(firstId))
    api = {
      get: vi.fn(async (url: string) => {
        if (url === '/api/settings') return {
          vault_path: db.getSetting('vault_path'),
          active_campaign_id: db.getSetting('active_campaign_id'),
          ai_provider: (db.getSetting('ai_provider') as 'claude' | 'agy' | undefined) ?? 'claude',
          ai_model: db.getSetting('ai_model') ?? '',
        }
        if (url === '/api/campaigns') return db.listCampaigns()
        if (url.startsWith('/api/campaigns/')) return { ...db.getCampaign(Number(url.split('/').at(-1))), entityPaths: {} }
        if (url === '/api/vault/entities?type=pc') return [{
          slug: `pc-${db.getSetting('active_campaign_id')}`,
          data: { name: `Party ${db.getSetting('active_campaign_id')}` },
        }]
        throw new Error(`Unexpected GET: ${url}`)
      }),
      post: vi.fn(async (url: string, body: { name?: string }) => {
        if (url === '/api/campaigns' && body.name) {
          const campaign = db.createCampaign({ name: body.name, slug: body.name.toLowerCase(), vaultSubPath: body.name.toLowerCase() })
          if (db.listCampaigns().length === 1) db.setSetting('active_campaign_id', String(campaign.id))
          return campaign
        }
        if (url.endsWith('/activate')) {
          const id = Number(url.split('/').at(-2))
          db.setSetting('active_campaign_id', String(id))
          return db.getCampaign(id)
        }
        throw new Error(`Unexpected POST: ${url}`)
      }),
      put: vi.fn(async (url: string, body: { name?: string; vaultSubPath?: string; key?: string; value?: string }) => {
        if (url === '/api/settings' && body.key && body.value !== undefined) {
          if (body.key === 'ai_model' && !body.value.trim()) db.deleteSetting(body.key)
          else db.setSetting(body.key, body.value)
        }
        else db.updateCampaign(Number(url.split('/').at(-1)), { name: body.name, vaultSubPath: body.vaultSubPath })
      }),
      del: vi.fn(async (url: string) => {
        const id = Number(url.split('/').at(-1))
        db.deleteCampaign(id)
        if (db.getSetting('active_campaign_id') === String(id)) db.deleteSetting('active_campaign_id')
      }),
    }
    reload = vi.fn()
    type Request = {
      data: ReturnType<typeof shallowRef<unknown>>
      error: ReturnType<typeof shallowRef<unknown>>
      refresh: () => Promise<void>
    }
    const cache = new Map<string, Promise<Request> & Request>()
    vi.stubGlobal('useApi', () => api)
    const asyncData = (key: string, handler: () => Promise<unknown>, options?: { default: () => unknown }) => {
      const existing = cache.get(key)
      if (existing) return existing
      const data = shallowRef(options?.default())
      const error = shallowRef<unknown>(null)
      const refresh = async () => {
        try {
          data.value = await handler()
          error.value = null
        } catch (cause) {
          error.value = cause
        }
      }
      const result = { data, error, refresh }
      const request = Object.assign(refresh().then(() => result), result)
      cache.set(key, request)
      return request
    }
    vi.stubGlobal('useAsyncData', asyncData)
    const bindings = {
      useApi: () => api,
      useTokenImages: () => ({ images: ref({}), refresh: vi.fn() }),
      useCampaignRegistry,
      useState: (_key: string, initial: () => unknown) => ref(initial()),
      useAsyncData: asyncData,
      useRoute: () => reactive({ path: '/settings', fullPath: '/settings', params: { id: String(firstId) } }),
      reloadNuxtApp: reload,
    }
    const Sidebar = compileComponent('components/AppSidebar.vue', bindings)
    const Settings = compileComponent('pages/settings.vue', bindings)
    const CampaignDetail = compileComponent('pages/campaigns/[id].vue', bindings)
    const PageHero = compileComponent('components/PageHero.vue', bindings)
    wrapper = mount(defineComponent({
      setup: () => () => h(Suspense, null, { default: () => h('div', [h(Sidebar), h(Settings), h(CampaignDetail)]) }),
    }), {
      global: {
        components: { PageHero },
        stubs: {
          Teleport: true,
          NuxtLink: defineComponent({ props: ['to'], setup: (props, { slots }) => () => h('a', { href: props.to }, slots.default?.()) }),
        },
      },
    })
    await flushPromises()
  })

  afterEach(() => {
    wrapper?.unmount()
    db.close()
    vi.unstubAllGlobals()
  })

  it('uses one shared registry and displays the current campaign', () => {
    expect(wrapper.get('.campaign-btn').text()).toBe('Emberfall')
    expect(wrapper.get('.campaign-card.active .campaign-name').text()).toBe('Emberfall')
    expect(api.get.mock.calls.filter(([url]) => url === '/api/settings')).toHaveLength(1)
    expect(api.get.mock.calls.filter(([url]) => url === '/api/campaigns')).toHaveLength(1)
  })

  it('adds newly created campaigns to the sidebar without a page reload', async () => {
    await wrapper.get('.create-form input').setValue('Westmarch')
    await wrapper.get('.create-form button').trigger('click')
    await flushPromises()
    await wrapper.get('.campaign-btn').trigger('click')
    expect(wrapper.get('.campaign-dropdown').text()).toContain('Westmarch')
    expect(wrapper.get('.campaign-btn').text()).toBe('Emberfall')
    expect(reload).not.toHaveBeenCalled()
  })

  it('reflects campaign activation from Settings in the sidebar and refreshes Party', async () => {
    await wrapper.get('.btn-activate').trigger('click')
    await flushPromises()
    expect(wrapper.get('.campaign-btn').text()).toBe('Northreach')
    expect(wrapper.get('.campaign-card.active .campaign-name').text()).toBe('Northreach')
    expect(wrapper.get('.sidebar-nav').text()).toContain(`Party ${secondId}`)
    expect(reload).toHaveBeenCalledWith({ force: true })
  })

  it('switches from the sidebar and marks the selected campaign in both views', async () => {
    await wrapper.get('.campaign-btn').trigger('click')
    await wrapper.findAll('.campaign-option').find(option => option.text() === 'Northreach')!.trigger('click')
    await flushPromises()
    expect(wrapper.get('.campaign-btn').text()).toBe('Northreach')
    expect(wrapper.get('.campaign-card.active .campaign-name').text()).toBe('Northreach')
    expect(wrapper.find('.campaign-dropdown').exists()).toBe(false)
    expect(reload).toHaveBeenCalledWith({ force: true })
    await wrapper.get('.campaign-btn').trigger('click')
    expect(wrapper.get('.campaign-option.current').text()).toBe('Northreach')
  })

  it('forces reloads for rapid successive campaign switches', async () => {
    await wrapper.get('.btn-activate').trigger('click')
    await flushPromises()
    await wrapper.get('.btn-activate').trigger('click')
    await flushPromises()
    expect(wrapper.get('.campaign-btn').text()).toBe('Emberfall')
    expect(reload).toHaveBeenCalledTimes(2)
    expect(reload.mock.calls.every(([options]) => options.force === true)).toBe(true)
  })

  it('updates the sidebar immediately after renaming a campaign', async () => {
    await wrapper.get('.campaign-detail input').setValue('New Emberfall')
    await wrapper.get('.btn-save').trigger('click')
    await flushPromises()
    expect(wrapper.get('.campaign-btn').text()).toBe('New Emberfall')
    expect(wrapper.get('.campaign-card.active .campaign-name').text()).toBe('New Emberfall')
  })

  it('removes deleted campaigns and leaves selection available after deleting the active campaign', async () => {
    await wrapper.get('.campaign-card.active .btn-delete').trigger('click')
    await flushPromises()
    expect(wrapper.get('.campaign-btn').text()).toBe('Select campaign')
    expect(wrapper.get('.sidebar-nav').text()).not.toContain(`Party ${firstId}`)
    await wrapper.get('.campaign-btn').trigger('click')
    expect(wrapper.get('.campaign-dropdown').text()).not.toContain('Emberfall')
    expect(wrapper.get('.campaign-dropdown').text()).toContain('Northreach')
  })

  it('shows the first newly created campaign as active after all campaigns have been deleted', async () => {
    await wrapper.get('.campaign-card.active .btn-delete').trigger('click')
    await flushPromises()
    await wrapper.get('.btn-delete').trigger('click')
    await flushPromises()
    expect(wrapper.get('.campaign-btn').text()).toBe('No campaigns')
    await wrapper.get('.create-form input').setValue('Newworld')
    await wrapper.get('.create-form button').trigger('click')
    await flushPromises()
    expect(wrapper.get('.campaign-btn').text()).toBe('Newworld')
    expect(wrapper.get('.campaign-card.active .campaign-name').text()).toBe('Newworld')
  })

  it('shows failed switches without changing the selected campaign or reloading', async () => {
    api.post.mockRejectedValueOnce(new Error('Activation failed'))
    await wrapper.get('.campaign-btn').trigger('click')
    await wrapper.findAll('.campaign-option').find(option => option.text() === 'Northreach')!.trigger('click')
    await flushPromises()
    expect(wrapper.get('.campaign-error').text()).toContain('Activation failed')
    expect(wrapper.get('.campaign-btn').text()).toBe('Emberfall')
    expect(reload).not.toHaveBeenCalled()
  })

  it('does not treat a failed registry refresh as a successful mutation', async () => {
    api.get.mockRejectedValueOnce(new Error('Registry unavailable'))
    await wrapper.get('.create-form input').setValue('Westmarch')
    await wrapper.get('.create-form button').trigger('click')
    await flushPromises()
    expect(wrapper.get('.settings-page [role="alert"]').text()).toContain('Registry unavailable')
    expect(wrapper.get<HTMLInputElement>('.create-form input').element.value).toBe('Westmarch')
    expect(reload).not.toHaveBeenCalled()
  })

  it('saves selected AI provider and optional model in Settings', async () => {
    await wrapper.get('[data-provider="agy"]').trigger('click')
    await wrapper.get('.ai-model-input').setValue('gemini-4-carbon-low')
    await wrapper.get('.ai-settings-form').trigger('submit')
    await flushPromises()

    expect(db.getSetting('ai_provider')).toBe('agy')
    expect(db.getSetting('ai_model')).toBe('gemini-4-carbon-low')
    expect(wrapper.get('.ai-settings-form .ui-success').text()).toBe('Saved.')
  })
})
