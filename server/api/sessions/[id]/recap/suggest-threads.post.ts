import type { Database } from '~/server/utils/db'
import { runOneShot, extractJson } from '~/server/utils/aiGenerate'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const sessionId = Number(getRouterParam(event, 'id'))

  const allEvents = db.getTimelineEvents(sessionId)
  const active = allEvents.filter(e => !e.deleted)
  const timelineLines: string[] = []
  for (const e of active) {
    const time = new Date(e.createdAt + 'Z').toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    const text = e.editedContent ?? e.content
    if (e.eventType === 'scene_activated') {
      timelineLines.push(`\n[${time}] === Scene Start: ${text} ===`)
    } else if (e.eventType === 'scene_closed') {
      timelineLines.push(`[${time}] === Scene End: ${text} ===`)
    } else {
      timelineLines.push(`[${time}] ${text}`)
    }
  }
  const timelineText = timelineLines.join('\n') || '(no events recorded)'

  // Get existing threads to avoid duplicating them
  const existingThreads = db.listThreads()
  const existingTitles = existingThreads.map(t => t.title).join(', ') || 'none'

  const prompt = `You are helping a tabletop RPG game master manage story threads after a session.

Here are the session timeline events (what happened during the session):
${timelineText}

Existing threads (do not suggest duplicates): ${existingTitles}

Based on what happened this session, suggest:
1. Any NEW story threads that seem to have started (new mysteries, conflicts, goals, relationships)
2. For each EXISTING thread that was clearly advanced this session, suggest a development note

Respond with ONLY a JSON object (no explanation, no markdown, no code fences) in this exact format:
{
  "newThreads": [
    { "title": "...", "description": "..." }
  ],
  "developments": [
    { "threadTitle": "...", "content": "..." }
  ]
}

Keep thread titles short and evocative (3-7 words). Keep development notes factual and brief (1-2 sentences). Only suggest things clearly evidenced in the timeline.`

  const raw = await runOneShot(prompt)
  const parsed = extractJson(raw) as {
    newThreads: Array<{ title: string; description: string }>
    developments: Array<{ threadTitle: string; content: string }>
  }

  if (!Array.isArray(parsed.newThreads) || !Array.isArray(parsed.developments)) {
    throw createError({ statusCode: 500, statusMessage: 'AI returned unexpected format' })
  }

  return {
    newThreads: parsed.newThreads,
    developments: parsed.developments,
  }
})
