import type { Database } from '~/server/utils/db'
import { runOneShot, extractJson } from '~/server/utils/aiGenerate'
import { formatTimelineForAi, extractSceneSlugs, LINKED_ENTITIES_HINT } from '~/server/utils/recapUtils'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))

  const timelineEvents = db.getTimelineEvents(id)
  const formattedTimeline = formatTimelineForAi(db, timelineEvents)

  const sceneSlugs = extractSceneSlugs(timelineEvents)

  const sceneBlock = sceneSlugs.length > 0
    ? `\n\nThe following scenes were played this session. Before writing, use the read_entity tool to fetch the full content of each scene (entityType: "scene") so you can weave their narrative details into the recap:\n${sceneSlugs.map(s => `- slug: "${s}"`).join('\n')}`
    : ''

  const prompt = `You are helping a tabletop RPG game master write a session recap.

Here is the session timeline (events are grouped by scene, with timestamps):
${formattedTimeline}${sceneBlock}

${LINKED_ENTITIES_HINT}

Please write two things:

1. A PLAYER RECAP: A 2-4 paragraph prose summary written in second-person ("You...") or third-person past tense, suitable for sharing with players before the next session. It should capture the major story beats, key decisions, important NPCs encountered, and where things stand at the end. Keep it engaging and narrative -- not a bullet list. Use the scene descriptions to enrich the narrative with setting details, atmosphere, and context that the timeline alone doesn't capture.

2. A STATE SNAPSHOT: A concise DM-facing summary of current world state after this session. Use bullet points. Include: key NPC relationship changes, locations visited/changed, items found or lost, plot threads advanced or opened, and any world state changes. This feeds into the next prep session.

Write story only, in both parts: no HP, Stress, Fear, Hope, dice, rolls, rounds or other game mechanics, even where the scene notes mention them. Say what happened ("Khari's blow felled Kolbeinn"), not how it was resolved.

Respond with ONLY a JSON object (no explanation, no markdown, no code fences) in this exact format:
{"playerRecap":"...", "stateSnapshot":"..."}`

  const raw = await runOneShot(prompt)
  const parsed = extractJson(raw) as { playerRecap: string; stateSnapshot: string }

  if (typeof parsed.playerRecap !== 'string' || typeof parsed.stateSnapshot !== 'string') {
    throw createError({ statusCode: 500, statusMessage: 'AI returned unexpected format' })
  }

  return { playerRecap: parsed.playerRecap, stateSnapshot: parsed.stateSnapshot }
})
