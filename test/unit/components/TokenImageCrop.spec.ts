// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { compileComponent } from '../../utils/component'

type Opts = { method?: string; body?: { crop: unknown } }

async function setup(crop: unknown = null, load = true) {
  const $fetch = vi.fn(async (_url: string, opts?: Opts) => opts?.method ? {} : { filename: 'a.png', crop })
  const Comp = compileComponent('components/TokenImageCrop.vue', { $fetch })
  const w = mount(Comp, { props: { ownerType: 'adversary_token', ownerRef: 'drake' } })
  await flushPromises()
  const img = w.find('img')
  if (load) {
    Object.defineProperty(img.element, 'naturalWidth', { value: 300 })
    Object.defineProperty(img.element, 'naturalHeight', { value: 200 })
    await img.trigger('load')
  }
  const patches = () => $fetch.mock.calls.filter(c => c[1]?.method === 'PATCH').map(c => (c[1] as Opts).body!.crop)
  return { w, $fetch, patches, frame: w.find('.tic-frame') }
}
const ev = (x: number, id = 1, button = 0) => ({ clientX: x, clientY: 100, pointerId: id, button })

describe('TokenImageCrop', () => {
  it('a drag then pointer-up sends one PATCH with a clamped crop', async () => {
    const { frame, patches } = await setup()
    await frame.trigger('pointerdown', ev(100))
    await frame.trigger('pointermove', ev(5000))
    await frame.trigger('pointerup', ev(5000))
    await flushPromises()
    expect(patches()).toEqual([{ x: 1 / 3, y: 0.5, zoom: 1, aspect: 1.5 }])
  })

  it('ignores input before the image has loaded', async () => {
    const { frame, patches } = await setup(null, false)
    await frame.trigger('pointerdown', ev(100))
    await frame.trigger('pointermove', ev(150))
    await frame.trigger('pointerup', ev(150))
    expect(patches()).toEqual([])
  })

  it('ignores a second pointer and a non-primary button', async () => {
    const { frame, patches } = await setup()
    await frame.trigger('pointerdown', ev(100, 1, 2))
    await frame.trigger('pointermove', ev(150, 1))
    await frame.trigger('pointerup', ev(150, 1))
    expect(patches()).toEqual([])
    await frame.trigger('pointerdown', ev(100, 1))
    await frame.trigger('pointerdown', ev(100, 2))
    await frame.trigger('pointermove', ev(150, 2))
    await frame.trigger('pointerup', ev(150, 2))
    expect(patches()).toEqual([])
    await frame.trigger('pointermove', ev(150, 1))
    await frame.trigger('pointerup', ev(150, 1))
    expect(patches()).toHaveLength(1)
  })

  it('a plain click does not save', async () => {
    const { frame, patches } = await setup()
    await frame.trigger('pointerdown', ev(100))
    await frame.trigger('pointerup', ev(100))
    expect(patches()).toEqual([])
  })

  it('slider saves once on change, not on input', async () => {
    const { w, patches } = await setup()
    const s = w.find('input[type=range]')
    ;(s.element as HTMLInputElement).value = '2'
    await s.trigger('input')
    expect(patches()).toEqual([])
    await s.trigger('change')
    await flushPromises()
    expect(patches()).toEqual([{ x: 0.5, y: 0.5, zoom: 2, aspect: 1.5 }])
  })

  it('Reset sends crop null', async () => {
    const { w, patches } = await setup({ x: 0.5, y: 0.5, zoom: 2, aspect: 1.5 })
    await w.find('.tic-reset').trigger('click')
    expect(patches()).toEqual([null])
  })

  it('saves a corrected crop when the stored aspect is stale', async () => {
    const { patches } = await setup({ x: 0.5, y: 0.5, zoom: 2, aspect: 1 })
    expect(patches()).toEqual([{ x: 0.5, y: 0.5, zoom: 2, aspect: 1.5 }])
  })

  it('shows an error when the load fails', async () => {
    const Comp = compileComponent('components/TokenImageCrop.vue', { $fetch: vi.fn(async () => { throw new Error('x') }) })
    const w = mount(Comp, { props: { ownerType: 'pc_token', ownerRef: 'a' } })
    await flushPromises()
    expect(w.find('.tic-error').text()).toContain('Could not load')
  })
})
