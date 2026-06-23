import { runOneShot, extractJson } from '~/server/utils/aiGenerate'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const timeline: string = body.timeline ?? ''

  const prompt = `You are helping a tabletop RPG game master write a session recap.

Here are the session timeline events (what happened during the session):
${timeline || '(no events recorded)'}

Please write two things:

1. A PLAYER RECAP: A 2-4 paragraph prose summary written in second-person ("You...") or third-person past tense, suitable for sharing with players before the next session. It should capture the major story beats, key decisions, important NPCs encountered, and where things stand at the end. Keep it engaging and narrative -- not a bullet list.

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
