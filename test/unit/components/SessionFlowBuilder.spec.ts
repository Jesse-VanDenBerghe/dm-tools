// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils'
import * as Vue from 'vue'
import type { SessionFlowBlock } from '~/server/utils/db'
import { compileComponent } from '../../utils/component'

describe('prep scene board', () => {
  let wrapper: VueWrapper
  let blocks: Vue.Ref<SessionFlowBlock[]>
  let moveScene: ReturnType<typeof vi.fn>
  let open: ReturnType<typeof vi.fn>
  let get: ReturnType<typeof vi.fn>
  let refresh: ReturnType<typeof vi.fn>

  const scenes = [
    { slug: 'market', data: { name: 'Market intrigue', sceneType: 'social', hook: 'A familiar face has a secret.' }, body: '' },
    { slug: 'storm', data: { name: 'Storm at sea', sceneType: 'travel', status: 'retired' }, body: '' },
    { slug: 'ruins', data: { name: 'Ancient ruins', sceneType: 'exploration', hook: 'An unopened door.' }, body: '' },
    { slug: 'draft', data: { name: 'Unfinished scene', status: 'draft' }, body: '' },
    { slug: 'retired', data: { name: 'Old scene', status: 'retired' }, body: '' },
  ]

  beforeEach(async () => {
    blocks = Vue.ref([
      { id: 1, sessionId: 1, blockType: 'scene', sceneSlug: 'market', content: null, sortOrder: 0 },
      { id: 2, sessionId: 1, blockType: 'note', sceneSlug: null, content: 'Keep the hidden letter.', sortOrder: 1 },
      { id: 3, sessionId: 1, blockType: 'backup', sceneSlug: 'storm', content: null, sortOrder: 2 },
    ])
    moveScene = vi.fn(async () => {})
    refresh = vi.fn(async () => {})
    open = vi.fn()
    get = vi.fn(async () => scenes)
    const component = compileComponent('components/SessionFlowBuilder.vue', {
      useApi: () => ({ get }),
      useSlideOver: () => ({ open }),
      useAiChat: () => ({ onDataChanged: vi.fn() }),
    })
    wrapper = mount(component, {
      props: { sessionId: 1 },
      global: { provide: { sessionFlow: { blocks, moveScene, refresh } } },
    })
    await flushPromises()
  })

  afterEach(() => {
    wrapper?.unmount()
  })

  it('shows available scenes in Unused and keeps selected retired scenes visible', () => {
    const unused = wrapper.get('.column-unused')
    expect(unused.text()).toContain('Ancient ruins')
    expect(unused.text()).not.toContain('Market intrigue')
    expect(unused.text()).not.toContain('Unfinished scene')
    expect(unused.text()).not.toContain('Old scene')
    expect(wrapper.get('.column-scene').text()).toContain('Market intrigue')
    expect(wrapper.get('.column-backup').text()).toContain('Storm at sea')
  })

  it('searches only Unused without hiding selected scenes', async () => {
    await wrapper.get('input[type="search"]').setValue('unopened')
    expect(wrapper.get('.column-unused').text()).toContain('Ancient ruins')
    await wrapper.get('input[type="search"]').setValue('no match')
    expect(wrapper.get('.column-unused').text()).toContain('No unused scenes match')
    expect(wrapper.get('.column-scene').text()).toContain('Market intrigue')
    expect(wrapper.get('.column-backup').text()).toContain('Storm at sea')
  })

  it('opens scene titles in the side panel without navigation links', async () => {
    await wrapper.get('.column-scene .scene-name-link').trigger('click')
    expect(open).toHaveBeenCalledWith('scene', 'market')
    expect(wrapper.find('a[href*="/world/scene/"]').exists()).toBe(false)
  })

  it('offers a keyboard-accessible way to move scenes between columns', async () => {
    expect(wrapper.find('select').exists()).toBe(false)
    expect(wrapper.find('.card-actions').exists()).toBe(false)
    await wrapper.get('.column-unused .scene-name-link').trigger('keydown', { key: 'ArrowRight' })
    expect(moveScene).toHaveBeenCalledWith('ruins', 'scene', undefined)
  })

  it('keeps keyboard focus on the scene after moving to another column', async () => {
    document.body.appendChild(wrapper.element)
    moveScene.mockImplementationOnce(async () => {
      blocks.value.push({ id: 4, sessionId: 1, blockType: 'scene', sceneSlug: 'ruins', content: null, sortOrder: 3 })
    })
    const title = wrapper.get<HTMLButtonElement>('.column-unused .scene-name-link')
    title.element.focus()
    await title.trigger('keydown', { key: 'ArrowRight' })
    await flushPromises()
    expect(document.activeElement).toBe(wrapper.get('.column-scene button[data-scene-slug="ruins"]').element)
  })

  it('does not move scenes beyond the board edges', async () => {
    await wrapper.get('.column-unused .scene-name-link').trigger('keydown', { key: 'ArrowLeft' })
    await wrapper.get('.column-backup .scene-name-link').trigger('keydown', { key: 'ArrowRight' })
    expect(moveScene).not.toHaveBeenCalled()
  })

  it('supports dragging an unused scene into an empty column or before a card', async () => {
    await wrapper.get('.column-unused .planning-card').trigger('dragstart')
    await wrapper.get('.column-scene .planning-card').trigger('drop')
    expect(moveScene).toHaveBeenCalledWith('ruins', 'scene', 1)
    await wrapper.get('.column-unused .planning-card').trigger('dragstart')
    await wrapper.get('.column-backup').trigger('drop')
    expect(moveScene).toHaveBeenCalledWith('ruins', 'backup', undefined)
  })

  it('returns selected scenes to Unused without deleting vault entities', async () => {
    await wrapper.get('.column-scene .planning-card').trigger('dragstart')
    await wrapper.get('.column-unused').trigger('drop')
    expect(moveScene).toHaveBeenCalledWith('market', 'unused', undefined)
    expect(get).toHaveBeenCalledWith('/api/vault/entities?type=scene')
  })

  it('keeps notes read-only and retains them when scene roles change', async () => {
    expect(wrapper.get('.existing-notes').text()).toContain('Keep the hidden letter.')
    expect(wrapper.find('textarea').exists()).toBe(false)
    blocks.value[0]!.blockType = 'backup'
    await Vue.nextTick()
    expect(wrapper.get('.column-scene').text()).not.toContain('Market intrigue')
    expect(wrapper.get('.column-backup').text()).toContain('Market intrigue')
    expect(wrapper.get('.existing-notes').text()).toContain('Keep the hidden letter.')
  })

  it('allows ordering without dragging and reflects the current Primary order', async () => {
    blocks.value.push({ id: 4, sessionId: 1, blockType: 'scene', sceneSlug: 'ruins', content: null, sortOrder: 3 })
    await Vue.nextTick()
    const cards = wrapper.findAll('.column-scene .planning-card')
    expect(cards.map(card => card.get('.run-position').text())).toEqual(['1', '2'])
    await wrapper.get('button[aria-label="Move Ancient ruins up"]').trigger('click')
    expect(moveScene).toHaveBeenCalledWith('ruins', 'scene', 1)
    await flushPromises()
    await wrapper.get('button[aria-label="Move Market intrigue down"]').trigger('click')
    expect(moveScene).toHaveBeenCalledWith('market', 'scene', undefined)
  })

  it('shows failed moves and reloads server state instead of silently succeeding', async () => {
    moveScene.mockRejectedValueOnce(new Error('Could not save the scene.'))
    await wrapper.get('.column-unused .planning-card').trigger('dragstart')
    await wrapper.get('.column-scene').trigger('drop')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('Could not save the scene.')
    expect(refresh).toHaveBeenCalledOnce()
    expect(wrapper.get('.column-unused').text()).toContain('Ancient ruins')
  })

  it('blocks further changes while a move is being saved', async () => {
    let finish: (() => void) | undefined
    moveScene.mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve }))
    await wrapper.get('.column-unused .planning-card').trigger('dragstart')
    await wrapper.get('.column-scene').trigger('drop')
    expect(wrapper.get('.scene-planning').attributes('aria-busy')).toBe('true')
    expect(wrapper.findAll('.planning-card').every(card => card.attributes('draggable') === 'false')).toBe(true)
    await wrapper.get('.column-unused .scene-name-link').trigger('keydown', { key: 'ArrowRight' })
    expect(moveScene).toHaveBeenCalledOnce()
    finish?.()
    await flushPromises()
    expect(wrapper.get('.scene-planning').attributes('aria-busy')).toBe('false')
  })
})
