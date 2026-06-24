import type { Database, TimelineEvent } from '~/server/utils/db'
import { runOneShot, extractJson } from '~/server/utils/aiGenerate'

function formatTimelineForAi(events: TimelineEvent[]): string {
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

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))
  const body = await readBody(event)
  const section: string = body.section ?? 'playerRecap'
  const currentText: string = body.currentText ?? ''
  const instruction: string = body.instruction ?? ''

  const timelineEvents = db.getTimelineEvents(id)
  const formattedTimeline = formatTimelineForAi(timelineEvents)

  const sceneSlugs = [...new Set(
    timelineEvents
      .filter(e => e.eventType === 'scene_activated' && e.entityRef)
      .map(e => e.entityRef!)
  )]

  const sceneBlock = sceneSlugs.length > 0 && section === 'playerRecap'
    ? `\n\nScenes played this session (use read_entity with entityType "scene" to fetch their content for narrative detail):\n${sceneSlugs.map(s => `- slug: "${s}"`).join('\n')}\n`
    : ''

  const sectionLabel = section === 'playerRecap'
    ? 'player-facing prose recap (2nd or 3rd person past tense)'
    : 'DM state snapshot (bullet points of world state changes)'

  const prompt = `You are helping a tabletop RPG game master refine part of a session recap.

Session timeline for context:
${formattedTimeline}${sceneBlock}

Current ${sectionLabel}:
${currentText || '(empty)'}

Refinement instruction from the DM:
${instruction}

Please rewrite the text following the instruction. Keep the same style and format appropriate for this section (${sectionLabel}). Do not add explanation or commentary.

Respond with ONLY a JSON object (no explanation, no markdown, no code fences) in this exact format:
{"text":"..."}`

  const raw = await runOneShot(prompt)
  const parsed = extractJson(raw) as { text: string }

  if (typeof parsed.text !== 'string') {
    throw createError({ statusCode: 500, statusMessage: 'AI returned unexpected format' })
  }

  return { text: parsed.text }
})
