export interface BoxRect { left: number; top: number; width: number; height: number }

// pad grows the rect on every side, so a drop just outside the edge still counts.
export function insideRect(x: number, y: number, r: BoxRect, pad = 0): boolean {
  return x >= r.left - pad && x <= r.left + r.width + pad && y >= r.top - pad && y <= r.top + r.height + pad
}

// Pointer position as 0..1 fractions of the box, clamped so a token never leaves it.
export function pointToFraction(x: number, y: number, r: BoxRect): { x: number; y: number } {
  const clamp = (v: number) => Math.min(1, Math.max(0, v))
  return { x: clamp(r.width ? (x - r.left) / r.width : 0), y: clamp(r.height ? (y - r.top) / r.height : 0) }
}

// A pointerup this close to its pointerdown is a tap, not a drag.
export function isTap(sx: number, sy: number, x: number, y: number, threshold = 5): boolean {
  return Math.hypot(x - sx, y - sy) <= threshold
}
