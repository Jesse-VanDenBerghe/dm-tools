import type { Database } from '~/server/utils/db'
import { getConfiguredAiProvider } from '~/server/utils/aiSettings'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const body = await readBody(event)
  const { label } = body

  if (!label) {
    throw createError({ statusCode: 400, statusMessage: 'Missing required field: label' })
  }

  const conversation = db.ai.createConversation({
    cliSessionId: '',
    label,
    provider: getConfiguredAiProvider(),
  })
  return conversation
})
