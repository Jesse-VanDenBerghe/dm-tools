// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { compileComponent } from '../../utils/component'

const TokenAvatar = compileComponent('components/TokenAvatar.vue', {})
const image = { url: '/api/table/images/a.png', crop: null }

describe('TokenAvatar', () => {
  it('renders the picture as a background disc', () => {
    const w = mount(TokenAvatar, { props: { image, size: 20, side: 'pc' }, slots: { default: 'AB' } })
    const style = w.find('.token-avatar').attributes('style')!
    expect(style).toContain('url("/api/table/images/a.png")')
    expect(style).toContain('width: 20px')
    expect(w.text()).toBe('')
  })
  it('renders the slot without a picture', () => {
    const w = mount(TokenAvatar, { props: { image: null }, slots: { default: 'AB' } })
    expect(w.find('.token-avatar').exists()).toBe(false)
    expect(w.text()).toBe('AB')
  })
})
