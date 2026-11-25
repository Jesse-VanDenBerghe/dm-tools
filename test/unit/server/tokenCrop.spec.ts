import { describe, expect, it } from 'vitest'
import { clampCrop, cropToBackground, panCrop, tokenBackground } from '~/utils/tokenCrop'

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
