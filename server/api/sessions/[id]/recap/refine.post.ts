import type { Database } from '~/server/utils/db'
import { runOneShot, extractJson } from '~/server/utils/aiGenerate'
import { formatTimelineForAi, extractSceneSlugs, LINKED_ENTITIES_HINT } from '~/server/utils/recapUtils'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))
  const body = await readBody(event)
  const section: string = body.section ?? 'playerRecap'
  const currentText: string = body.currentText ?? ''
  const instruction: string = body.instruction ?? ''

  const timelineEvents = db.getTimelineEvents(id)
  const formattedTimeline = formatTimelineForAi(db, timelineEvents)

  const sceneSlugs = extractSceneSlugs(timelineEvents)

  const sceneBlock = sceneSlugs.length > 0 && section === 'playerRecap'
    ? `\n\nScenes played this session (use read_entity with entityType "scene" to fetch their content for narrative detail):\n${sceneSlugs.map(s => `- slug: "${s}"`).join('\n')}\n`
    : ''

  const sectionLabel = section === 'playerRecap'
    ? 'player-facing prose recap (2nd or 3rd person past tense)'
    : 'DM state snapshot (bullet points of world state changes)'

  const prompt = `You are helping a tabletop RPG game master refine part of a session recap.

Session timeline for context:
${formattedTimeline}${sceneBlock}
${LINKED_ENTITIES_HINT}

Current ${sectionLabel}:
${currentText || '(empty)'}

Refinement instruction from the DM:
${instruction}

Please rewrite the text following the instruction. Keep the same style and format appropriate for this section (${sectionLabel}). Do not add explanation or commentary. Keep it to story: no HP, Stress, Fear, Hope, dice, rolls or other game mechanics unless the DM asks for them.

Respond with ONLY a JSON object (no explanation, no markdown, no code fences) in this exact format:
{"text":"..."}`

  const raw = await runOneShot(prompt)
  const parsed = extractJson(raw) as { text: string }

  if (typeof parsed.text !== 'string') {
    throw createError({ statusCode: 500, statusMessage: 'AI returned unexpected format' })
  }

  return { text: parsed.text }
})
