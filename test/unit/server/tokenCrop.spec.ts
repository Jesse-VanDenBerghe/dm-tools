import { describe, expect, it } from 'vitest'
import { clampCrop, cropToBackground, panCrop, stripBackground, tokenBackground } from '~/utils/tokenCrop'

const c = (x: number, y: number, zoom: number, aspect: number) => ({ x, y, zoom, aspect })

describe('tokenCrop', () => {
  it('null crop is cover/center', () => {
    expect(cropToBackground(null)).toEqual({ backgroundSize: 'cover', backgroundPosition: 'center' })
  })
  it('known case: aspect 1.5, zoom 2, x .75', () => {
    expect(cropToBackground(c(0.75, 0.5, 2, 1.5))).toEqual({ backgroundSize: '300% 200%', backgroundPosition: '87.5% 50%' })
  })
  it('zoom 1 has no NaN on the pinned axis (wide and tall)', () => {
    expect(cropToBackground(c(0.5, 0.5, 1, 1))).toEqual({ backgroundSize: '100% 100%', backgroundPosition: '50% 50%' })
    expect(cropToBackground(c(0.5, 0.5, 1, 2))).toEqual({ backgroundSize: '200% 100%', backgroundPosition: '50% 50%' })
    expect(cropToBackground(c(0.5, 0.5, 1, 0.5))).toEqual({ backgroundSize: '100% 200%', backgroundPosition: '50% 50%' })
  })
  it('clamps the centre at the edges', () => {
    expect(clampCrop(c(0, 1, 2, 1.5))).toEqual(c(1 / 6, 0.75, 2, 1.5))
    expect(clampCrop(c(0.9, 0.1, 1, 1))).toEqual(c(0.5, 0.5, 1, 1))
    expect(clampCrop(c(0, 0, 2, 0.5))).toEqual(c(0.25, 0.125, 2, 0.5))
  })
  it('pan: dragging right decreases x, scaled by frame and image size, then clamped', () => {
    const p = panCrop(c(0.5, 0.5, 2, 1), 40, 0, 200) // kx 2 -> 40 / (2*200) = 0.1
    expect(p.x).toBeCloseTo(0.4)
    expect(p.y).toBe(0.5)
    expect(panCrop(c(0.5, 0.5, 2, 1), -10000, 10000, 200)).toEqual(c(0.75, 0.25, 2, 1))
  })
})

describe('tokenBackground', () => {
  it('is empty without an image', () => {
    expect(tokenBackground(null)).toEqual({})
  })
  it('quotes the url and adds the crop', () => {
    expect(tokenBackground({ url: '/a.png', crop: null })).toEqual({ backgroundImage: 'url("/a.png")', backgroundRepeat: 'no-repeat', backgroundSize: 'cover', backgroundPosition: 'center' })
    expect(tokenBackground({ url: '/a.png', crop: { x: 0.5, y: 0.5, zoom: 2, aspect: 1 } }).backgroundSize).toBe('200% 200%')
  })
})

describe('stripBackground', () => {
  // strip 400x100: wide image (aspect 2) at zoom 1 -> imgH = 100/0.75 = 133.3, imgW = 266.7 -> scaled up to cover 400 wide
  it('null crop is cover high', () => {
    expect(stripBackground(null, 400, 100)).toEqual({ backgroundSize: 'cover', backgroundPosition: 'center 25%' })
  })
  it('null crop honours a custom position', () => {
    expect(stripBackground(null, 400, 100, 'center').backgroundPosition).toBe('center')
  })
  it('centred crop puts the centre at 30%/50% of the strip', () => {
    const r = stripBackground(c(0.5, 0.5, 2, 1), 100, 100)
    // imgH = 266.7, imgW = 266.7; left = 30 - 133.3, top = 50 - 133.3
    expect(r.backgroundSize).toBe(`${100 / 0.75 * 2}px ${100 / 0.75 * 2}px`)
    expect(parseFloat(r.backgroundPosition)).toBeCloseTo(30 - 0.5 * 266.667, 2)
    expect(r.backgroundPosition.split(' ')[1]).toBe(`${50 - 0.5 * 266.66666666666666}px`)
  })
  it('crop near an edge clamps without a gap', () => {
    const r = stripBackground(c(0.1, 0.9, 2, 1), 400, 100)
    // scaled up to 400x400; naive left would be +60, clamped to 0; y pulled in by clampCrop to 0.75
    expect(r.backgroundPosition).toBe('0px -250px')
  })
  it('aspect < 1 uses zoom / aspect', () => {
    const r = stripBackground(c(0.5, 0.5, 1, 0.5), 100, 100)
    expect(parseFloat(r.backgroundSize.split(' ')[1]!)).toBeCloseTo(100 / 0.75 * 2, 5)
    expect(parseFloat(r.backgroundSize.split(' ')[0]!)).toBeCloseTo(100 / 0.75, 5)
  })
  it('aspect > 1 uses zoom', () => {
    const r = stripBackground(c(0.5, 0.5, 1.5, 2), 100, 100)
    expect(parseFloat(r.backgroundSize.split(' ')[1]!)).toBeCloseTo(200, 5)
    expect(parseFloat(r.backgroundSize.split(' ')[0]!)).toBeCloseTo(400, 5)
  })
  it('scales up uniformly to cover', () => {
    const r = stripBackground(c(0.5, 0.5, 1, 2), 400, 100)
    const [w, h] = r.backgroundSize.split(' ').map(parseFloat) as [number, number]
    expect(w).toBeCloseTo(400, 5)
    expect(w / h).toBeCloseTo(2, 5)
    expect(h).toBeGreaterThanOrEqual(100)
  })
})
