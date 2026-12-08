// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import type { Combatant, SessionMapToken } from '~/server/utils/db'
import { canTarget } from '~/utils/combatTarget'
import { hitToken, insideRect, isTap, pointToFraction } from '~/utils/mapPoint'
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

describe('hit-test and targeting', () => {
  const tokens = [{ id: 1, x: 100, y: 100 }, { id: 2, x: 120, y: 100 }]
  it('picks the nearest token within the radius', () => {
    expect(hitToken(115, 100, tokens, 26)).toBe(2)
    expect(hitToken(300, 300, tokens, 26)).toBeNull()
  })
  it('only allows standing opposing combatants', () => {
    const pc = { id: 1, isPlayer: true, currentHp: 3 }
    expect(canTarget(pc, { id: 2, isPlayer: false, currentHp: 1 })).toBe(true)
    expect(canTarget(pc, { id: 3, isPlayer: true, currentHp: 1 })).toBe(false)
    expect(canTarget(pc, { id: 2, isPlayer: false, currentHp: 0 })).toBe(false)
    expect(canTarget({ ...pc, currentHp: 0 }, { id: 2, isPlayer: false, currentHp: 1 })).toBe(false)
    expect(canTarget(pc, pc)).toBe(false)
    expect(canTarget(undefined, pc)).toBe(false)
  })
})

const base = { sessionId: 1, maxHp: 6, currentHp: 6, maxStress: 3, currentStress: 0, armorSlots: 0, armorSlotsUsed: 0, conditions: '', notes: '', evasion: 10, thresholdMajor: 5, thresholdSevere: 10, pcSlug: null, sourceSlug: null, currentHope: 0 }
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
    expect(wrapper.get('.map-box [data-token="1"]').element.parentElement?.getAttribute('style')).toContain('left: 25%')
    expect(wrapper.findAll('.tray .token').map(t => t.text())).toEqual(['GH1', 'GH2'])
  })

  it('fades hidden tokens and badges their other conditions', async () => {
    const marked = combatants.map((c, i) => i === 0 ? { ...c, conditions: 'Hidden,Restrained,Burning' } : c)
    const wrapper = mount(CombatMap, { props: { image: '/x.png', combatants: marked } })
    await loaded(wrapper)
    const wrap = wrapper.get(`[data-token="${marked[0]!.id}"]`).element.parentElement!
    expect(wrap.classList.contains('cond-hidden')).toBe(true)
    expect([...wrap.querySelectorAll('.cond-badge')].map(b => [b.getAttribute('aria-label'), b.className])).toEqual([['Restrained', 'cond-badge restrained'], ['Burning', 'cond-badge other']])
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

  it('shows a token picture instead of initials, keeps the side ring, and a defeated one keeps its cross', async () => {
    const list: Combatant[] = [
      { ...base, id: 1, name: 'Mira', isPlayer: true, mapX: 0.25, mapY: 0.5 },
      { ...base, id: 3, name: 'Dead', isPlayer: false, currentHp: 0, mapX: 0.5, mapY: 0.5 },
    ]
    const tokenImages = { 1: { url: '/api/table/images/a.png', crop: null }, 3: { url: '/api/table/images/b.png', crop: null } }
    const wrapper = mount(CombatMap, { props: { image: '/x.png', combatants: list, tokenImages } })
    await loaded(wrapper)
    const mira = wrapper.get('[data-token="1"]')
    expect(mira.attributes('style')).toContain('a.png')
    expect(mira.text()).toBe('')
    expect(mira.classes()).toEqual(expect.arrayContaining(['pic', 'pc']))
    expect(mira.attributes('aria-label')).toBe('Mira')
    expect(wrapper.get('[data-token="3"]').classes()).toEqual(expect.arrayContaining(['down', 'pic', 'adversary']))
    const zoomed = mount(CombatMap, { props: { image: '/x.png', combatants: list, tokenImages: { 1: { url: '/a.png', crop: { x: 0.5, y: 0.5, zoom: 2, aspect: 1 } } } } })
    await loaded(zoomed)
    expect(zoomed.get('[data-token="1"]').attributes('style')).toContain('background-size: 200% 200%')
    const el = wrapper.get('[data-token="1"]').element
    el.getBoundingClientRect = () => ({ left: 0, top: 0, width: 52, height: 52, right: 52, bottom: 52, x: 0, y: 0, toJSON: () => ({}) })
    el.dispatchEvent(pointer('pointerdown', 20, 20))
    el.dispatchEvent(pointer('pointermove', 80, 80))
    await wrapper.vm.$nextTick()
    expect(wrapper.get('.ghost.pic').attributes('style')).toContain('a.png')
    const noPic = mount(CombatMap, { props: { image: '/x.png', combatants: list, tokenImages: { 3: tokenImages[3] } } })
    await loaded(noPic)
    expect(noPic.get('[data-token="1"]').text()).toBe('MI')
    expect(noPic.get('[data-token="1"]').attributes('style')).toBeUndefined()
  })

  describe('from the map', () => {
    const map: Combatant[] = [
      { ...base, id: 1, name: 'Mira', isPlayer: true, mapX: 0.25, mapY: 0.5 },
      { ...base, id: 2, name: 'Ally', isPlayer: true, mapX: 0.5, mapY: 0.5 },
      { ...base, id: 3, name: 'Ghoul', isPlayer: false, mapX: 0.75, mapY: 0.5 },
      { ...base, id: 4, name: 'Dead', isPlayer: false, currentHp: 0, mapX: 0.5, mapY: 0.2 },
    ]
    // box left 100, top 50, 400x200 -> centres: 1 (200,150), 2 (300,150), 3 (400,150), 4 (300,90)
    async function setup() {
      const wrapper = mount(CombatMap, { props: { image: '/x.png', combatants: map, selectedId: null }, attachTo: document.body })
      await loaded(wrapper)
      wrapper.get('.map-box').element.getBoundingClientRect = () => ({ ...rect, right: 500, bottom: 250, x: 100, y: 50, toJSON: () => ({}) })
      for (const [id, cx, cy] of [[1, 200, 150], [2, 300, 150], [3, 400, 150], [4, 300, 90]] as [number, number, number][]) {
        wrapper.get(`[data-token="${id}"]`).element.getBoundingClientRect = () => ({ left: cx - 26, top: cy - 26, width: 52, height: 52, right: cx + 26, bottom: cy + 26, x: cx - 26, y: cy - 26, toJSON: () => ({}) })
      }
      return wrapper
    }
    function dragTo(wrapper: ReturnType<typeof mount>, id: number, from: [number, number], to: [number, number]) {
      const el = wrapper.get(`[data-token="${id}"]`).element
      el.dispatchEvent(pointer('pointerdown', ...from))
      el.dispatchEvent(pointer('pointerup', ...to))
    }

    it('drop on an opposing standing token emits attack and does not move', async () => {
      const wrapper = await setup()
      dragTo(wrapper, 1, [200, 150], [400, 152])
      expect(wrapper.emitted('attack')).toEqual([[{ attackerId: 1, targetId: 3 }]])
      expect(wrapper.emitted('move')).toBeUndefined()
      wrapper.unmount()
    })

    it('drop on a same-side or defeated token does nothing', async () => {
      const wrapper = await setup()
      dragTo(wrapper, 1, [200, 150], [300, 150])
      dragTo(wrapper, 3, [400, 150], [300, 90])
      expect(wrapper.emitted('attack')).toBeUndefined()
      expect(wrapper.emitted('move')).toBeUndefined()
      wrapper.unmount()
    })

    it('a tap selects, and a defeated token cannot be dragged', async () => {
      const wrapper = await setup()
      dragTo(wrapper, 2, [300, 150], [301, 150])
      expect(wrapper.emitted('select')).toEqual([[2]])
      dragTo(wrapper, 4, [300, 90], [400, 150])
      expect(wrapper.emitted('attack')).toBeUndefined()
      wrapper.unmount()
    })

    it('prefers a valid target over an overlapping ally or downed token', async () => {
      const crowd: Combatant[] = [
        { ...base, id: 1, name: 'Mira', isPlayer: true, mapX: 0.25, mapY: 0.5 },
        { ...base, id: 2, name: 'Ally', isPlayer: true, mapX: 0.75, mapY: 0.5 },
        { ...base, id: 3, name: 'Ghoul', isPlayer: false, mapX: 0.76, mapY: 0.5 },
      ]
      const wrapper = mount(CombatMap, { props: { image: '/x.png', combatants: crowd }, attachTo: document.body })
      await loaded(wrapper)
      wrapper.get('.map-box').element.getBoundingClientRect = () => ({ ...rect, right: 500, bottom: 250, x: 100, y: 50, toJSON: () => ({}) })
      const el = wrapper.get('[data-token="1"]').element
      el.getBoundingClientRect = () => ({ left: 174, top: 124, width: 52, height: 52, right: 226, bottom: 176, x: 174, y: 124, toJSON: () => ({}) })
      el.dispatchEvent(pointer('pointerdown', 200, 150))
      // ally centre is 400,150 (closer to the drop), ghoul centre is 404,150
      el.dispatchEvent(pointer('pointerup', 401, 150))
      expect(wrapper.emitted('attack')).toEqual([[{ attackerId: 1, targetId: 3 }]])
      wrapper.unmount()
    })

    it('only highlights placed targets, not tray tokens, while dragging', async () => {
      const mixed: Combatant[] = [...map, { ...base, id: 5, name: 'Tray Ghoul', isPlayer: false, mapX: null, mapY: null }]
      const wrapper = mount(CombatMap, { props: { image: '/x.png', combatants: mixed }, attachTo: document.body })
      await loaded(wrapper)
      wrapper.get('[data-token="1"]').element.dispatchEvent(pointer('pointerdown', 200, 150))
      await wrapper.vm.$nextTick()
      expect(wrapper.find('.map-box [data-token="3"]').element.parentElement?.className).toContain('valid-target')
      expect(wrapper.get('.tray [data-token="5"]').element.parentElement?.className).not.toMatch(/valid-target|dim/)
      wrapper.unmount()
    })

    it('a tap on a defeated token selects it but a drag does nothing', async () => {
      const wrapper = await setup()
      dragTo(wrapper, 4, [300, 90], [301, 90])
      expect(wrapper.emitted('select')).toEqual([[4]])
      dragTo(wrapper, 4, [300, 90], [150, 200])
      expect(wrapper.emitted('move')).toBeUndefined()
      wrapper.unmount()
    })

    it('shows a message instead of dead tokens when the image fails to load', async () => {
      const wrapper = mount(CombatMap, { props: { image: '/x.png', combatants: map }, attachTo: document.body })
      wrapper.get('img').element.dispatchEvent(new Event('error'))
      await wrapper.vm.$nextTick()
      expect(wrapper.text()).toContain('Map image failed to load')
      expect(wrapper.find('.map-box [data-token]').exists()).toBe(false)
      wrapper.unmount()
    })

    it('shows initials in the disc with the full label as title', async () => {
      const wrapper = await setup()
      const t = wrapper.get('[data-token="3"]')
      expect(t.text()).toBe('GH')
      expect(t.attributes('title')).toBe('Ghoul')
      wrapper.unmount()
    })

    it('renders NPC tokens, opens picker, drags onto/off map, taps to open, and removes from tray', async () => {
      const PickerStub = defineComponent({
        name: 'EntityPickerPopover',
        props: ['visible', 'entityTypes', 'label'],
        emits: ['select', 'close'],
        setup(props) {
          return () => h('div', { class: 'picker-stub', 'data-visible': String(props.visible), 'data-types': JSON.stringify(props.entityTypes) })
        },
      })
      const npcTokens: SessionMapToken[] = [
        { id: 10, sessionId: 1, entityType: 'npc', entitySlug: 'greta', label: 'Greta', mapX: 0.75, mapY: 0.5 },
        { id: 11, sessionId: 1, entityType: 'npc', entitySlug: 'pip', label: 'Pip', mapX: null, mapY: null },
        { id: 12, sessionId: 1, entityType: 'npc', entitySlug: 'pip', label: 'Pip', mapX: null, mapY: null },
      ]
      const wrapper = mount(CombatMap, {
        props: { image: '/x.png', combatants: map, mapTokens: npcTokens },
        global: { stubs: { EntityPickerPopover: PickerStub } },
        attachTo: document.body,
      })
      await loaded(wrapper)

      // Placed vs unplaced NPC tokens with .token.npc and duplicate numbering
      expect(wrapper.get('.map-box [data-npc-token="10"]').classes()).toContain('npc')
      expect(wrapper.findAll('.tray .token.npc').map(t => t.text())).toEqual(['PI1', 'PI2'])

      // Drag unplaced NPC token 11 onto the map -> move-npc (not attack/move)
      const box = wrapper.get('.map-box').element
      const tray = wrapper.get('.tray').element
      box.getBoundingClientRect = () => ({ ...rect, right: 500, bottom: 250, x: 100, y: 50, toJSON: () => ({}) })
      tray.getBoundingClientRect = () => ({ left: 600, top: 50, width: 100, height: 200, right: 700, bottom: 250, x: 600, y: 50, toJSON: () => ({}) })

      const centred = (el: Element, cx: number, cy: number) => { el.getBoundingClientRect = () => ({ left: cx - 26, top: cy - 26, width: 52, height: 52, right: cx + 26, bottom: cy + 26, x: cx - 26, y: cy - 26, toJSON: () => ({}) }) }

      const npcInTray = wrapper.get('.tray [data-npc-token="11"]').element
      centred(npcInTray, 650, 100)
      npcInTray.dispatchEvent(pointer('pointerdown', 650, 100))
      npcInTray.dispatchEvent(pointer('pointerup', 300, 150))
      expect(wrapper.emitted('move-npc')).toEqual([[11, 0.5, 0.5]])
      expect(wrapper.emitted('attack')).toBeUndefined()

      // Drag placed NPC token 10 back to tray -> unplace-npc; tap -> open-npc
      const npcOnMap = wrapper.get('.map-box [data-npc-token="10"]').element
      centred(npcOnMap, 400, 150)
      npcOnMap.dispatchEvent(pointer('pointerdown', 400, 150))
      npcOnMap.dispatchEvent(pointer('pointerup', 401, 150))
      expect(wrapper.emitted('open-npc')).toEqual([['greta']])

      npcOnMap.dispatchEvent(pointer('pointerdown', 400, 150))
      npcOnMap.dispatchEvent(pointer('pointerup', 650, 100))
      expect(wrapper.emitted('unplace-npc')).toEqual([[10]])

      // Remove button on tray NPC token emits remove-npc
      await wrapper.get('.npc-remove').trigger('click')
      expect(wrapper.emitted('remove-npc')).toEqual([[11]])

      // Add NPC opens EntityPickerPopover with ['npc'] and selecting emits add-npc
      await wrapper.get('.add-npc-btn').trigger('click')
      const picker = wrapper.getComponent(PickerStub)
      expect(picker.props('visible')).toBe(true)
      expect(picker.props('entityTypes')).toEqual(['npc'])
      picker.vm.$emit('select', { entityType: 'npc', entitySlug: 'hale', name: 'Captain Hale' })
      expect(wrapper.emitted('add-npc')).toEqual([[{ slug: 'hale', name: 'Captain Hale' }]])

      wrapper.unmount()
    })

    it('renders the tray as a compact horizontal dock with count, empty state, and drop-ready feedback', async () => {
      // All tokens placed -> compact empty state, no strip rendered
      const wrapper = await setup()
      expect(wrapper.find('.tray').classes()).toContain('empty')
      expect(wrapper.find('.tray-strip').exists()).toBe(false)
      expect(wrapper.find('.tray-count').exists()).toBe(false)
      expect(wrapper.text()).toContain('All placed')

      // Dragging a placed token highlights tray as drop-ready
      wrapper.get('.map-box [data-token="1"]').element.dispatchEvent(pointer('pointerdown', 200, 150))
      await wrapper.vm.$nextTick()
      expect(wrapper.find('.tray').classes()).toContain('drop-ready')
      expect(wrapper.text()).toContain('Drop here to unplace')
      wrapper.get('.map-box [data-token="1"]').element.dispatchEvent(pointer('pointercancel', 200, 150))
      wrapper.unmount()

      // Multiple unplaced tokens -> count pill + single horizontal strip
      const many = mount(CombatMap, {
        props: {
          image: '/x.png',
          combatants: [
            ...map,
            { ...base, id: 5, name: 'Scout A', isPlayer: false, mapX: null, mapY: null },
            { ...base, id: 6, name: 'Scout B', isPlayer: false, mapX: null, mapY: null },
          ],
          mapTokens: [{ id: 10, sessionId: 1, entityType: 'npc', entitySlug: 'greta', label: 'Greta', mapX: null, mapY: null }],
        },
        attachTo: document.body,
      })
      await loaded(many)
      expect(many.get('.tray-count').text()).toBe('3')
      expect(many.findAll('.tray-strip > .token-wrap')).toHaveLength(3)
      many.unmount()
    })
  })
})
