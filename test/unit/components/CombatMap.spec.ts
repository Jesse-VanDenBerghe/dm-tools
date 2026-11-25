// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import type { Combatant } from '~/server/utils/db'
import { insideRect, isTap, pointToFraction } from '~/utils/mapPoint'
import { compileComponent } from '../../utils/component'

const CombatMap = compileComponent('components/CombatMap.vue', {})
const rect = { left: 100, top: 50, width: 400, height: 200 }

describe('map point math', () => {
  it('converts a pointer to fractions of the box and clamps', () => {
    expect(pointToFraction(300, 150, rect)).toEqual({ x: 0.5, y: 0.5 })
    expect(pointToFraction(0, 999, rect)).toEqual({ x: 0, y: 1 })
    expect(pointToFraction(1, 1, { left: 0, top: 0, width: 0, height: 0 })).toEqual({ x: 0, y: 0 })
  })
  it('detects points inside a rect', () => {
    expect(insideRect(150, 100, rect)).toBe(true)
    expect(insideRect(99, 100, rect)).toBe(false)
    expect(insideRect(90, 100, rect, 26)).toBe(true)
  })
  it('treats a tiny movement as a tap', () => {
    expect(isTap(10, 10, 13, 12)).toBe(true)
    expect(isTap(10, 10, 30, 10)).toBe(false)
  })
})

const base = { sessionId: 1, maxHp: 6, currentHp: 6, maxStress: 3, currentStress: 0, armorSlots: 0, armorSlotsUsed: 0, conditions: '', notes: '', evasion: 10, thresholdMajor: 5, thresholdSevere: 10, pcSlug: null, currentHope: 0 }
const combatants: Combatant[] = [
  { ...base, id: 1, name: 'Mira', isPlayer: true, mapX: 0.25, mapY: 0.5 },
  { ...base, id: 2, name: 'Ghoul', isPlayer: false, mapX: null, mapY: null },
  { ...base, id: 3, name: 'Ghoul', isPlayer: false, mapX: null, mapY: null },
]

function pointer(type: string, x: number, y: number) {
  const e = new Event(type, { bubbles: true }) as Event & Record<string, unknown>
  Object.assign(e, { clientX: x, clientY: y, pointerId: 1, button: 0 })
  return e
}

async function loaded(wrapper: ReturnType<typeof mount>) {
  const img = wrapper.get('img').element
  Object.defineProperty(img, 'naturalWidth', { value: 800 })
  Object.defineProperty(img, 'naturalHeight', { value: 400 })
  Object.defineProperty(img, 'complete', { value: true })
  img.dispatchEvent(new Event('load'))
  await wrapper.vm.$nextTick()
}

describe('CombatMap', () => {
  it('splits placed tokens from the tray and numbers duplicates', async () => {
    const wrapper = mount(CombatMap, { props: { image: '/x.png', combatants } })
    await loaded(wrapper)
    expect(wrapper.find('.map-box [data-token="1"]').attributes('style')).toContain('left: 25%')
    expect(wrapper.findAll('.tray .token').map(t => t.text())).toEqual(['Ghoul 1', 'Ghoul 2'])
  })

  it('emits move with fractions on drop over the map, and unplace on drop over the tray', async () => {
    const wrapper = mount(CombatMap, { props: { image: '/x.png', combatants }, attachTo: document.body })
    await loaded(wrapper)
    const box = wrapper.get('.map-box').element
    const tray = wrapper.get('.tray').element
    box.getBoundingClientRect = () => ({ ...rect, right: 500, bottom: 250, x: 100, y: 50, toJSON: () => ({}) })
    tray.getBoundingClientRect = () => ({ left: 600, top: 50, width: 100, height: 200, right: 700, bottom: 250, x: 600, y: 50, toJSON: () => ({}) })

    const centred = (el: Element, cx: number, cy: number) => { el.getBoundingClientRect = () => ({ left: cx - 26, top: cy - 26, width: 52, height: 52, right: cx + 26, bottom: cy + 26, x: cx - 26, y: cy - 26, toJSON: () => ({}) }) }
    const tokenIn = wrapper.get('.tray [data-token="2"]').element
    centred(tokenIn, 650, 100)
    tokenIn.dispatchEvent(pointer('pointerdown', 650, 100))
    tokenIn.dispatchEvent(pointer('pointerup', 300, 150))
    expect(wrapper.emitted('move')).toEqual([[2, 0.5, 0.5]])

    const tokenOnMap = wrapper.get('.map-box [data-token="1"]').element
    centred(tokenOnMap, 200, 150)
    tokenOnMap.dispatchEvent(pointer('pointerdown', 200, 150))
    tokenOnMap.dispatchEvent(pointer('pointerup', 650, 100))
    expect(wrapper.emitted('unplace')).toEqual([[1]])
    wrapper.unmount()
  })

  it('emits nothing for a tap, and hides tokens until the image has loaded', async () => {
    const wrapper = mount(CombatMap, { props: { image: '/x.png', combatants }, attachTo: document.body })
    expect(wrapper.find('.map-box [data-token]').exists()).toBe(false)
    await loaded(wrapper)
    wrapper.get('.map-box').element.getBoundingClientRect = () => ({ ...rect, right: 500, bottom: 250, x: 100, y: 50, toJSON: () => ({}) })
    const token = wrapper.get('.map-box [data-token="1"]').element
    token.dispatchEvent(pointer('pointerdown', 200, 150))
    token.dispatchEvent(pointer('pointerup', 202, 151))
    expect(wrapper.emitted('move')).toBeUndefined()
    expect(wrapper.emitted('unplace')).toBeUndefined()
    wrapper.unmount()
  })
})
