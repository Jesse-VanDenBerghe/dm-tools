// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'
import { compileComponent } from '../../utils/component'
import { revealOwner } from '~/utils/revealOwner'

const owner = { ownerType: 'adversary_token', ownerRef: 'drake' } as const

function setup(artUrl: string | null, current: { url: string; label: string; ownerType: string; ownerRef: string } | null = null) {
  const ctl = { reveal: ref(current), show: vi.fn(async () => {}), hide: vi.fn(async () => {}) }
  const Comp = compileComponent('components/RevealToggle.vue', { inject: (_k: string, d: unknown) => ctl ?? d })
  return { ctl, w: mount(Comp, { props: { owner, artUrl } }) }
}

describe('revealOwner', () => {
  it('uses sourceSlug, falls back to pcSlug for players only', () => {
    expect(revealOwner({ isPlayer: false, sourceSlug: 'drake', pcSlug: null })).toEqual(owner)
    expect(revealOwner({ isPlayer: true, sourceSlug: null, pcSlug: 'ana' })).toEqual({ ownerType: 'pc_token', ownerRef: 'ana' })
    expect(revealOwner({ isPlayer: false, sourceSlug: null, pcSlug: 'ana' })).toBeNull()
  })
})

describe('RevealToggle', () => {
  it('is hidden without art', () => {
    expect(setup(null).w.find('button').exists()).toBe(false)
  })
  it('is hidden when no session is live', () => {
    const ctl = { reveal: ref(null), live: ref(false), show: vi.fn(), hide: vi.fn() }
    const Comp = compileComponent('components/RevealToggle.vue', { inject: () => ctl })
    expect(mount(Comp, { props: { owner, artUrl: '/api/table/images/a.png' } }).find('button').exists()).toBe(false)
  })
  it('Show art posts the owner', async () => {
    const { w, ctl } = setup('/api/table/images/a.png')
    expect(w.text()).toBe('Show art')
    await w.find('button').trigger('click')
    expect(ctl.show).toHaveBeenCalledWith(owner)
  })
  it('Hide art when this art is shown, and hides', async () => {
    const { w, ctl } = setup('/api/table/images/a.png', { url: '/api/table/images/a.png', label: 'Drake', ownerType: 'adversary_token', ownerRef: 'drake' })
    expect(w.text()).toBe('Hide art')
    await w.find('button').trigger('click')
    expect(ctl.hide).toHaveBeenCalled()
  })
  it('matches by owner, not url: another owner sharing the url is not shown; a new url for the same owner is', () => {
    expect(setup('/api/table/images/a.png', { url: '/api/table/images/a.png', label: 'X', ownerType: 'adversary_token', ownerRef: 'other' }).w.text()).toBe('Show art')
    const same = setup('/api/table/images/new.png', { url: '/api/table/images/old.png', label: 'Drake', ownerType: 'adversary_token', ownerRef: 'drake' })
    expect(same.w.text()).toBe('Hide art')
    expect(same.w.find('button').attributes('aria-pressed')).toBe('true')
    expect(same.w.find('button').attributes('aria-label')).toBe('Hide drake art')
  })
})
