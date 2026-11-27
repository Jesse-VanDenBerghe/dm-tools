import type { TokenCrop } from '~/server/utils/db'
import type { TokenImage } from '~/server/utils/tableTokens'

/** Image size as multiples of the disc diameter: zoom 1 makes the short side exactly fill the disc. */
function scale(c: TokenCrop) {
  return c.aspect >= 1 ? { kx: c.zoom * c.aspect, ky: c.zoom } : { kx: c.zoom, ky: c.zoom / c.aspect }
}

/** Keep the disc on the image: centre in [1/(2k), 1 - 1/(2k)] per axis (k == 1 pins it to 0.5). */
export function clampCrop(crop: TokenCrop): TokenCrop {
  const { kx, ky } = scale(crop)
  const fit = (v: number, k: number) => Math.min(1 - 1 / (2 * k), Math.max(1 / (2 * k), v))
  return { ...crop, x: fit(crop.x, kx), y: fit(crop.y, ky) }
}

export function cropToBackground(crop: TokenCrop | null): { backgroundSize: string; backgroundPosition: string } {
  if (!crop) return { backgroundSize: 'cover', backgroundPosition: 'center' }
  const { x, y } = clampCrop(crop)
  const { kx, ky } = scale(crop)
  const pos = (v: number, k: number) => Math.abs(1 - k) < 1e-9 ? 50 : (0.5 - v * k) / (1 - k) * 100
  return {
    backgroundSize: `${kx * 100}% ${ky * 100}%`,
    backgroundPosition: `${pos(x, kx)}% ${pos(y, ky)}%`,
  }
}

/** Inline style for a picture disc: the quoted url, no-repeat and the crop. {} without an image. */
export function tokenBackground(image: TokenImage | null | undefined): Record<string, string> {
  return image ? { backgroundImage: `url("${image.url}")`, backgroundRepeat: 'no-repeat', ...cropToBackground(image.crop) } : {}
}

/**
 * Pointer drag of (dxPx, dyPx) in a frame of framePx (the frame shows the same view as the token).
 * Convention: the image follows the pointer, so dragging right shows more of the image's left side and x decreases.
 */
export function panCrop(crop: TokenCrop, dxPx: number, dyPx: number, framePx: number): TokenCrop {
  const { kx, ky } = scale(crop)
  return clampCrop({ ...crop, x: crop.x - dxPx / (kx * framePx), y: crop.y - dyPx / (ky * framePx) })
}

/**
 * Background for a wide strip showing the token's face: the disc is ~75% of the strip height, the crop centre sits
 * at faceX (default 30%) across / faceY (default 50%) down, clamped so the image always covers. Null crop: cover at nullPosition (default high, faces sit high in portraits).
 */
export function stripBackground(crop: TokenCrop | null, stripW: number, stripH: number, nullPosition = 'center 25%', faceX = 0.3, faceY = 0.5): { backgroundSize: string; backgroundPosition: string } {
  if (!crop) return { backgroundSize: 'cover', backgroundPosition: nullPosition }
  const { x, y } = clampCrop(crop)
  const k = scale(crop).ky
  let imgH = stripH / 0.75 * k
  let imgW = imgH * crop.aspect
  const up = Math.max(stripW / imgW, stripH / imgH, 1)
  imgW *= up
  imgH *= up
  const left = Math.min(0, Math.max(stripW - imgW, faceX * stripW - x * imgW))
  const top = Math.min(0, Math.max(stripH - imgH, faceY * stripH - y * imgH))
  return { backgroundSize: `${imgW}px ${imgH}px`, backgroundPosition: `${left}px ${top}px` }
}

