/** Table mechanics, not story: kept off everything Quill writes from the timeline (recap, title, threads, world updates). */
const MECHANICAL = new Set([
  'combatant_changed', 'condition_changed', 'fear_changed', 'combat_round',
  'combat_attack', 'combat_action', 'countdown_reset',
])

const STAT_WORDS = /\b(HP|Stress|Fear|Hope|Armor)\b/i

/**
 * An attack or feature line without its counter bookkeeping ("3 HP lost", "1 Fear spent", "marks 1 Stress").
 * The first two " · " parts (who, and the attack or feature against whom) always stay, so a name never gets cut.
 */
export function withoutStatParts(content: string): string {
  const parts = content.split(' · ')
  return [...parts.slice(0, 2), ...parts.slice(2).filter(p => !STAT_WORDS.test(p))].join(' · ')
}

type TimelineLike = { id: number; eventType: string; content: string; editedContent?: string | null; createdAt: string; deleted?: boolean }

/**
 * The session as a story for Quill: scenes, notes, NPCs met, rests, death moves and who went down (with its flavor).
 * Fights stay as a start and an end, without rounds, Fear or rolls.
 */
/** Whether an event is part of the story Quill gets (see formatNarrativeTimeline). */
export const isStoryEvent = (e: { eventType: string; deleted?: boolean }) => !e.deleted && !MECHANICAL.has(e.eventType)

export function formatNarrativeTimeline(events: TimelineLike[], linked: Record<number, Array<{ entityType: string; entitySlug: string }>> = {}): string {
  const lines: string[] = []
  for (const e of events) {
    if (!isStoryEvent(e)) continue
    const time = new Date(e.createdAt + 'Z').toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    // entities the DM linked to the event say what it is about ("Is found" -> the Wight-Stone)
    const links = linked[e.id]?.length ? ` [linked: ${linked[e.id]!.map(l => `${l.entityType} ${l.entitySlug}`).join(', ')}]` : ''
    const text = (e.editedContent ?? e.content) + links
    if (e.eventType === 'scene_activated') lines.push(`\n[${time}] === Scene Start: ${text} ===`)
    else if (e.eventType === 'scene_closed') lines.push(`[${time}] === Scene End: ${text} ===`)
    else if (e.eventType === 'combat_started') lines.push(`[${time}] A fight breaks out`)
    else if (e.eventType === 'combat_ended') lines.push(`[${time}] The fight ends`)
    else lines.push(`[${time}] ${text}`)
  }
  return lines.length ? lines.join('\n') : '(no events recorded)'
}
