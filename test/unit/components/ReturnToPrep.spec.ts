// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref, Suspense } from 'vue'
import { flushPromises, mount, type DOMWrapper, type VueWrapper } from '@vue/test-utils'
import { compileComponent } from '../../utils/component'

const wrappers: VueWrapper[] = []
const priorButtons: HTMLButtonElement[] = []
afterEach(() => {
  wrappers.splice(0).forEach(wrapper => wrapper.unmount())
  priorButtons.splice(0).forEach(button => button.remove())
})

function button(wrapper: VueWrapper | DOMWrapper<Element>, text: string) {
  const found = wrapper.findAll('button').find(item => item.text() === text)
  if (!found) throw new Error(`Missing button: ${text}`)
  return found
}

function context(post = vi.fn(async (url: string) => ({ id: 42, phase: url.endsWith('/start') ? 'run' : 'prep', vaultSessionSlug: 'session-42' }))) {
  const cachedSession = ref({ id: 42, phase: 'run', vaultSessionSlug: 'session-42' })
  const useNuxtData = vi.fn(() => ({ data: cachedSession }))
  const api = { post, put: vi.fn(async () => ({ id: 42, phase: 'recap', vaultSessionSlug: 'session-42' })), get: vi.fn(async () => []) }
  const push = vi.fn(async () => {})
  const bindings = { useApi: () => api, useRouter: () => ({ push }), useNuxtData }
  const Dialog = compileComponent('components/ReturnToPrepDialog.vue', bindings)
  const global = { components: { ReturnToPrepDialog: Dialog }, stubs: { Teleport: true } }
  return { api, push, bindings, Dialog, global, cachedSession, useNuxtData }
}

async function dialog(post?: ReturnType<typeof vi.fn>) {
  const ctx = context(post)
  const wrapper = mount(ctx.Dialog, { props: { sessionId: 42 }, global: ctx.global, attachTo: document.body })
  wrappers.push(wrapper)
  await flushPromises()
  return { ...ctx, wrapper }
}

describe('return to prep dialog', () => {
  it('defaults to Preserve and requires explicit submission before changing the run', async () => {
    const { wrapper, api, cachedSession, useNuxtData } = await dialog()
    expect(wrapper.get('[role="dialog"]').attributes('aria-modal')).toBe('true')
    expect(wrapper.get('[role="dialog"]').attributes('aria-labelledby')).toBeTruthy()
    expect((wrapper.get('input[value="preserve"]').element as HTMLInputElement).checked).toBe(true)
    expect(document.activeElement).toBe(wrapper.get('input[value="preserve"]').element)
    expect(wrapper.text()).toContain('campaign Fear, character sheets, prep scenes, library entries, and prepared references unchanged')
    expect(api.post).not.toHaveBeenCalled()
    await wrapper.get('form').trigger('submit')
    expect(api.post).toHaveBeenCalledWith('/api/sessions/42/mark-prep', { mode: 'preserve' })
    await flushPromises()
    expect(wrapper.emitted('returned')).toEqual([[]])
    expect(useNuxtData).toHaveBeenCalledWith('session-42')
    expect(cachedSession.value.phase).toBe('prep')
  })

  it('selects Reset without submitting and warns before destructive confirmation', async () => {
    const { wrapper, api } = await dialog()
    await wrapper.get('input[value="reset"]').setValue(true)
    expect(api.post).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Permanently clear the timeline')
    expect(wrapper.text()).toContain('combat, active scene, and beat usage')
    expect(wrapper.text()).toContain('Reset cannot be undone')
    expect(button(wrapper, 'Return to prep').classes()).toContain('destructive')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(api.post).toHaveBeenCalledWith('/api/sessions/42/mark-prep', { mode: 'reset' })
  })

  it.each(['Cancel', 'X', 'Escape', 'overlay'])('cancels via %s without modifying data', async (action) => {
    const { wrapper, api } = await dialog()
    if (action === 'Cancel') await button(wrapper, 'Cancel').trigger('click')
    if (action === 'X') await wrapper.get('[aria-label="Cancel return to prep"]').trigger('click')
    if (action === 'Escape') document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    if (action === 'overlay') await wrapper.get('.return-overlay').trigger('click')
    expect(wrapper.emitted('cancel')).toEqual([[]])
    expect(api.post).not.toHaveBeenCalled()
  })

  it('traps focus and restores the trigger when closed', async () => {
    const prior = document.createElement('button')
    document.body.append(prior)
    priorButtons.push(prior)
    prior.focus()
    const { wrapper } = await dialog()
    const first = wrapper.get('[aria-label="Cancel return to prep"]').element as HTMLElement
    const last = button(wrapper, 'Return to prep').element as HTMLElement
    last.focus()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }))
    expect(document.activeElement).toBe(first)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }))
    expect(document.activeElement).toBe(last)
    prior.focus()
    expect(wrapper.get('[role="dialog"]').element.contains(document.activeElement)).toBe(true)
    wrapper.unmount()
    wrappers.splice(wrappers.indexOf(wrapper), 1)
    expect(document.activeElement).toBe(prior)
  })

  it('blocks duplicate submissions, choices and cancellation while saving', async () => {
    let resolve!: (value: unknown) => void
    const post = vi.fn(() => new Promise(done => { resolve = done }))
    const { wrapper } = await dialog(post)
    await wrapper.get('form').trigger('submit')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.get('fieldset').attributes('disabled')).toBeDefined()
    expect(button(wrapper, 'Returning…').attributes('disabled')).toBeDefined()
    await button(wrapper, 'Cancel').trigger('click')
    await wrapper.get('[aria-label="Cancel return to prep"]').trigger('click')
    await wrapper.get('.return-overlay').trigger('click')
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(wrapper.emitted('cancel')).toBeUndefined()
    expect(post).toHaveBeenCalledTimes(1)
    resolve({})
    await flushPromises()
    expect(wrapper.emitted('returned')).toEqual([[]])
  })

  it('shows the direct pending-sync 409 error without closing and allows a safe retry', async () => {
    const post = vi.fn()
      .mockRejectedValueOnce({ message: '[POST] 409', data: { statusMessage: 'Sync pending character changes before resetting this session.' } })
      .mockResolvedValueOnce({})
    const { wrapper } = await dialog(post)
    await wrapper.get('input[value="reset"]').setValue(true)
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toBe('Sync pending character changes before resetting this session.')
    expect(wrapper.emitted('returned')).toBeUndefined()
    expect(wrapper.emitted('cancel')).toBeUndefined()
    expect(button(wrapper, 'Return to prep').attributes('disabled')).toBeUndefined()
    await wrapper.get('input[value="preserve"]').setValue(true)
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(post).toHaveBeenLastCalledWith('/api/sessions/42/mark-prep', { mode: 'preserve' })
    expect(wrapper.emitted('returned')).toEqual([[]])
  })
})

describe('PhaseNav return to prep', () => {
  async function phase(phase = 'run', post?: ReturnType<typeof vi.fn>) {
    const ctx = context(post)
    const wrapper = mount(compileComponent('components/PhaseNav.vue', ctx.bindings), {
      props: { sessionId: 42, currentPhase: phase }, global: ctx.global, attachTo: document.body,
    })
    wrappers.push(wrapper)
    return { ...ctx, wrapper }
  }

  it.each(['preserve', 'reset'])('posts %s and navigates to prep only on success', async (mode) => {
    const { wrapper, api, push } = await phase()
    await button(wrapper, 'Back to prep').trigger('click')
    await flushPromises()
    expect(button(wrapper, 'Begin recap').attributes('disabled')).toBeDefined()
    expect(push).not.toHaveBeenCalled()
    await wrapper.get(`input[value="${mode}"]`).setValue(true)
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(api.post).toHaveBeenCalledWith('/api/sessions/42/mark-prep', { mode })
    expect(push).toHaveBeenCalledWith('/sessions/42/prep')
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
  })

  it('does not navigate or close on return failure and can cancel', async () => {
    const { wrapper, push, cachedSession } = await phase('run', vi.fn().mockRejectedValue(new Error('Cannot return now')))
    await button(wrapper, 'Back to prep').trigger('click')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toBe('Cannot return now')
    expect(push).not.toHaveBeenCalled()
    expect(cachedSession.value.phase).toBe('run')
    await button(wrapper, 'Cancel').trigger('click')
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(button(wrapper, 'Begin recap').attributes('disabled')).toBeUndefined()
  })

  it.each(['prep', 'ready'])('keeps the existing %s Start session action', async (currentPhase) => {
    const { wrapper, api, push, cachedSession } = await phase(currentPhase)
    expect(wrapper.text()).not.toContain('Back to prep')
    await button(wrapper, 'Start session').trigger('click')
    await flushPromises()
    expect(api.post).toHaveBeenCalledWith('/api/sessions/42/start', {})
    expect(push).toHaveBeenCalledWith('/sessions/42/run')
    expect(cachedSession.value.phase).toBe('run')
  })

  it('keeps Begin recap unchanged', async () => {
    const { wrapper, api, push, cachedSession } = await phase()
    await button(wrapper, 'Begin recap').trigger('click')
    await flushPromises()
    expect(api.put).toHaveBeenCalledWith('/api/sessions/42', { phase: 'recap' })
    expect(push).toHaveBeenCalledWith('/sessions/42/recap')
    expect(cachedSession.value.phase).toBe('recap')
  })
  it.each(['preserve', 'reset'])('updates the shared phase and prep header before navigating after %s', async mode => {
    const ctx = context()
    const Nav = compileComponent('components/PhaseNav.vue', ctx.bindings)
    ctx.push.mockImplementation(async path => {
      expect(ctx.cachedSession.value.phase).toBe(path.endsWith('/prep') ? 'prep' : 'run')
    })
    const wrapper = mount(defineComponent({
      setup: () => () => h(Nav, { sessionId: 42, currentPhase: ctx.cachedSession.value.phase }),
    }), { global: ctx.global, attachTo: document.body })
    wrappers.push(wrapper)
    await button(wrapper, 'Back to prep').trigger('click')
    await wrapper.get(`input[value="${mode}"]`).setValue(true)
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(ctx.push).toHaveBeenCalledWith('/sessions/42/prep')
    expect(wrapper.get('.phase-label').text()).toBe('prep')
    expect(button(wrapper, 'Start session').exists()).toBe(true)
    expect(wrapper.text()).not.toContain('Begin recap')
    expect(wrapper.text()).not.toContain('Back to prep')
    await button(wrapper, 'Start session').trigger('click')
    await flushPromises()
    expect(ctx.push).toHaveBeenLastCalledWith('/sessions/42/run')
    // on run the phase word is left out (the header says Live); the run controls show instead
    expect(wrapper.find('.phase-label').exists()).toBe(false)
    expect(wrapper.text()).toContain('Begin recap')
  })
})

describe('sessions list return to prep', () => {
  async function list(post?: ReturnType<typeof vi.fn>) {
    const ctx = context(post)
    const sessions = ref([
      { id: 42, phase: 'run', title: 'Current session', sessionNumber: 3, cover: null, recapExcerpt: null, scenes: [], threads: [], recentEvents: [], eventCount: 0 },
      { id: 43, phase: 'ready', title: 'Next session', sessionNumber: 4, cover: null, recapExcerpt: null, scenes: [], threads: [], recentEvents: [], eventCount: 0 },
    ])
    const refresh = vi.fn(async () => {})
    const component = compileComponent('pages/sessions/index.vue', {
      ...ctx.bindings,
      useAsyncData: () => Promise.resolve({ data: sessions, refresh }),
    })
    const wrapper = mount(defineComponent({ setup: () => () => h(Suspense, null, { default: () => h(component) }) }), {
      global: ctx.global, attachTo: document.body,
    })
    wrappers.push(wrapper)
    await flushPromises()
    return { ...ctx, wrapper, refresh }
  }

  it.each(['preserve', 'reset'])('returns the running session with %s and refreshes without navigating', async (mode) => {
    const { wrapper, api, push, refresh } = await list()
    await button(wrapper.get('.hero-actions'), 'Back to prep').trigger('click')
    await flushPromises()
    expect(push).not.toHaveBeenCalled()
    expect(api.post).not.toHaveBeenCalled()
    await wrapper.get(`input[value="${mode}"]`).setValue(true)
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(api.post).toHaveBeenCalledWith('/api/sessions/42/mark-prep', { mode })
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(push).not.toHaveBeenCalled()
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
  })

  it('cancels without refreshing or navigating', async () => {
    const { wrapper, api, push, refresh } = await list()
    await button(wrapper.get('.hero-actions'), 'Back to prep').trigger('click')
    await button(wrapper, 'Cancel').trigger('click')
    expect(api.post).not.toHaveBeenCalled()
    expect(push).not.toHaveBeenCalled()
    expect(refresh).not.toHaveBeenCalled()
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
  })

  it('keeps a failed running return in the dialog without refreshing or navigating', async () => {
    const { wrapper, api, push, refresh } = await list(vi.fn().mockRejectedValue(new Error('Return failed')))
    await button(wrapper.get('.hero-actions'), 'Back to prep').trigger('click')
    await wrapper.get('input[value="reset"]').setValue(true)
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(api.post).toHaveBeenCalledWith('/api/sessions/42/mark-prep', { mode: 'reset' })
    expect(wrapper.get('[role="alert"]').text()).toBe('Return failed')
    expect(push).not.toHaveBeenCalled()
    expect(refresh).not.toHaveBeenCalled()
  })

  it('keeps ready Back to prep as the existing empty-body action', async () => {
    const { wrapper, api, push, refresh } = await list()
    await wrapper.get('.node--ready').trigger('click')
    await button(wrapper.get('.hero-actions'), 'Back to prep').trigger('click')
    await flushPromises()
    expect(api.post).toHaveBeenCalledWith('/api/sessions/43/mark-prep', {})
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(push).not.toHaveBeenCalled()
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
  })

  it('still resumes the running session from the hero action', async () => {
    const { wrapper, push } = await list()
    await button(wrapper, 'Resume run').trigger('click')
    expect(push).toHaveBeenCalledWith('/sessions/42/run')
  })
})
