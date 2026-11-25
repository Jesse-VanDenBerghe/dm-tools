/** Short text for inside a token circle: initials of the name words plus a trailing duplicate number ("Hollow Drake 2" -> "HD2"). */
export function tokenInitials(label: string): string {
  const m = label.trim().match(/^(.*?)\s*(\d+)?$/)
  const words = (m?.[1] ?? '').split(/[\s-]+/).filter(Boolean)
  const base = words.length > 1 ? words.slice(0, 2).map(w => w[0]).join('') : (words[0] ?? '').slice(0, 2)
  return base.toUpperCase() + (m?.[2] ?? '')
}
