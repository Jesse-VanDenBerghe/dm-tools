import { formatNarrativeTimeline } from '~/utils/narrativeTimeline'
import type { Database, TimelineEvent } from '~/server/utils/db'

/** The session as a story for Quill, with each event's linked entities. */
export function formatTimelineForAi(db: Pick<Database, 'getTimelineEventEntities'>, events: TimelineEvent[]): string {
  return formatNarrativeTimeline(events, Object.fromEntries(events.map(e => [e.id, db.getTimelineEventEntities(e.id)])))
}

/** How Quill should read the [linked: type slug] tags in the timeline. */
export const LINKED_ENTITIES_HINT = 'Entities in [linked: type slug] are what that event is about; read them with read_entity (entityType and slug as given) so you can name and describe them.'

export function extractSceneSlugs(events: TimelineEvent[]): string[] {
  return [...new Set(
    events
      .filter(e => e.eventType === 'scene_activated' && e.entityRef)
      .map(e => e.entityRef!)
  )]
}
