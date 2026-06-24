import type { Database, TimelineEvent } from '~/server/utils/db'
import { runOneShot, extractJson } from '~/server/utils/aiGenerate'

function formatTimelineForAi(events: TimelineEvent[]): string {
  const active = events.filter(e => !e.deleted)
  if (active.length === 0) return '(no events recorded)'

  let currentScene: string | null = null
  const lines: string[] = []

  for (const e of active) {
    const time = new Date(e.createdAt + 'Z').toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    const text = e.editedContent ?? e.content

    if (e.eventType === 'scene_activated') {
      currentScene = text
      lines.push(`\n[${time}] === Scene Start: ${text} ===`)
    } else if (e.eventType === 'scene_closed') {
      lines.push(`[${time}] === Scene End: ${text} ===`)
      currentScene = null
    } else {
      lines.push(`[${time}] ${text}`)
    }
  }

  return lines.join('\n')
}

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))

  const timelineEvents = db.getTimelineEvents(id)
  const formattedTimeline = formatTimelineForAi(timelineEvents)

  const sceneSlugs = [...new Set(
    timelineEvents
      .filter(e => e.eventType === 'scene_activated' && e.entityRef)
      .map(e => e.entityRef!)
  )]

  const sceneBlock = sceneSlugs.length > 0
    ? `\n\nThe following scenes were played this session. Before writing, use the read_entity tool to fetch the full content of each scene (entityType: "scene") so you can weave their narrative details into the recap:\n${sceneSlugs.map(s => `- slug: "${s}"`).join('\n')}`
    : ''

  const prompt = `You are helping a tabletop RPG game master write a session recap.

Here is the session timeline (events are grouped by scene, with timestamps):
${formattedTimeline}${sceneBlock}

Please write two things:

1. A PLAYER RECAP: A 2-4 paragraph prose summary written in second-person ("You...") or third-person past tense, suitable for sharing with players before the next session. It should capture the major story beats, key decisions, important NPCs encountered, and where things stand at the end. Keep it engaging and narrative -- not a bullet list. Use the scene descriptions to enrich the narrative with setting details, atmosphere, and context that the timeline alone doesn't capture.

2. A STATE SNAPSHOT: A concise DM-facing summary of current world state after this session. Use bullet points. Include: key NPC relationship changes, locations visited/changed, items found or lost, plot threads advanced or opened, and any world state changes. This feeds into the next prep session.

Respond with ONLY a JSON object (no explanation, no markdown, no code fences) in this exact format:
{"playerRecap":"...", "stateSnapshot":"..."}`

  const raw = await runOneShot(prompt)
  const parsed = extractJson(raw) as { playerRecap: string; stateSnapshot: string }

  if (typeof parsed.playerRecap !== 'string' || typeof parsed.stateSnapshot !== 'string') {
    throw createError({ statusCode: 500, statusMessage: 'AI returned unexpected format' })
  }

  return { playerRecap: parsed.playerRecap, stateSnapshot: parsed.stateSnapshot }
})
