import type { TimelineEvent } from '~/server/utils/db'

export function formatTimelineForAi(events: TimelineEvent[]): string {
  const active = events.filter(e => !e.deleted)
  if (active.length === 0) return '(no events recorded)'

  const lines: string[] = []
  for (const e of active) {
    const time = new Date(e.createdAt + 'Z').toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    const text = e.editedContent ?? e.content

    if (e.eventType === 'scene_activated') {
      lines.push(`\n[${time}] === Scene Start: ${text} ===`)
    } else if (e.eventType === 'scene_closed') {
      lines.push(`[${time}] === Scene End: ${text} ===`)
    } else {
      lines.push(`[${time}] ${text}`)
    }
  }
  return lines.join('\n')
}

export function extractSceneSlugs(events: TimelineEvent[]): string[] {
  return [...new Set(
    events
      .filter(e => e.eventType === 'scene_activated' && e.entityRef)
      .map(e => e.entityRef!)
  )]
}
