import type { Database } from '~/server/utils/db'
import type { Campaign } from '~/server/utils/appDb'
import { startSession, getActiveSession, buildPrompt } from '~/server/utils/aiSessionManager'
import { sendMessage } from '~/server/utils/cliManager'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const campaign = event.context.campaign as Campaign
  const body = await readBody(event)
  const { conversationId, message, templateId } = body

  if (!conversationId || !message) {
    throw createError({ statusCode: 400, statusMessage: 'Missing required fields: conversationId, message' })
  }

  const conversation = db.ai.getConversation(conversationId)
  if (!conversation) {
    throw createError({ statusCode: 404, statusMessage: `Conversation not found: ${conversationId}` })
  }

  let active = getActiveSession(campaign.slug)

  if (!active || active.conversationId !== conversationId) {
    active = startSession({
      campaignSlug: campaign.slug,
      conversationId,
      resumeSessionId: conversation.cliSessionId || undefined,
    })
  }

  const prompt = buildPrompt({
    templateId,
    userInput: message,
    campaignName: campaign.name,
  })

  sendMessage(active.cliSession, prompt)
  db.ai.touchConversation(conversationId)

  return { success: true }
})
