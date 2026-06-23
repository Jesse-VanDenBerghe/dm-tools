import { runOneShot, extractJson } from '~/server/utils/aiGenerate'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const section: string = body.section ?? 'playerRecap'
  const currentText: string = body.currentText ?? ''
  const instruction: string = body.instruction ?? ''
  const timeline: string = body.timeline ?? ''

  const sectionLabel = section === 'playerRecap'
    ? 'player-facing prose recap (2nd or 3rd person past tense)'
    : 'DM state snapshot (bullet points of world state changes)'

  const prompt = `You are helping a tabletop RPG game master refine part of a session recap.

Session timeline events for context:
${timeline || '(no events recorded)'}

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
