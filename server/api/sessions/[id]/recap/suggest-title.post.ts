import type { Database } from '~/server/utils/db'
import { runOneShot, extractJson } from '~/server/utils/aiGenerate'
import { formatTimelineForAi } from '~/server/utils/recapUtils'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const id = Number(getRouterParam(event, 'id'))

  const session = db.getSession(id)
  if (!session) {
    throw createError({ statusCode: 404, statusMessage: `Session not found: ${id}` })
  }

  const recap = db.getSessionRecap(id)
  const timelineEvents = db.getTimelineEvents(id)
  const formattedTimeline = formatTimelineForAi(db, timelineEvents)

  const context = [
    recap?.playerRecap ? `Player recap:\n${recap.playerRecap}` : null,
    formattedTimeline ? `Timeline:\n${formattedTimeline}` : null,
  ].filter(Boolean).join('\n\n')

  const prompt = `You are helping a tabletop RPG game master name a session.

Here is what happened this session:
${context || 'No content yet.'}

Suggest a short, evocative session title (3-6 words). Think of it like a chapter title in a novel -- capture the defining moment or theme of the session. No punctuation at the end.

Respond with ONLY a JSON object: {"title":"..."}`

  const raw = await runOneShot(prompt)
  const parsed = extractJson(raw) as { title: string }

  if (typeof parsed.title !== 'string') {
    throw createError({ statusCode: 500, statusMessage: 'AI returned unexpected format' })
  }

  return { title: parsed.title }
})
