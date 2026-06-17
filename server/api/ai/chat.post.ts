import type { Database } from '~/server/utils/db'
import type { Campaign } from '~/server/utils/appDb'
import { startSession, getActiveSession, buildPrompt, sendSessionMessage } from '~/server/utils/aiSessionManager'
import { uploadManager } from '~/server/api/ai/upload.post'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const campaign = event.context.campaign as Campaign
  const body = await readBody(event)
  const { conversationId, message, templateId, imageId } = body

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

  let images: Array<{ data: string; mediaType: string }> | undefined
  let imageContext: { id: string; filename: string } | undefined

  if (imageId) {
    const imageData = uploadManager.readAsBase64(imageId)
    if (!imageData) {
      throw createError({ statusCode: 400, statusMessage: 'Image not found or expired' })
    }
    const resolved = uploadManager.resolve(imageId)
    images = [imageData]
    imageContext = { id: imageId, filename: resolved?.path.split('/').pop() || 'image' }
  }

  const prompt = buildPrompt({
    templateId,
    userInput: message,
    campaignName: campaign.name,
    imageContext,
  })

  sendSessionMessage(active, prompt, images)
  db.ai.touchConversation(conversationId)

  return { success: true }
})
