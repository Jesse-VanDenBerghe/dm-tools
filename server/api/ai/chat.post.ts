import type { Database } from '~/server/utils/db'
import type { Campaign } from '~/server/utils/appDb'
import { startSession, getActiveSession, buildPrompt, sendSessionMessage, getFileCategory } from '~/server/utils/aiSessionManager'
import { uploadManager } from '~/server/api/ai/upload.post'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const campaign = event.context.campaign as Campaign
  const body = await readBody(event)
  const { conversationId, message, templateId, fileId, imageId } = body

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

  let fileContext: { id: string; filename: string; path: string; type: 'image' | 'pdf' | 'text' } | undefined

  const uploadId = fileId || imageId
  if (uploadId) {
    const resolved = uploadManager.resolve(uploadId)
    if (!resolved) {
      throw createError({ statusCode: 400, statusMessage: 'File not found or expired' })
    }
    fileContext = {
      id: uploadId,
      filename: resolved.path.split('/').pop() || 'file',
      path: resolved.path,
      type: getFileCategory(resolved.mimeType),
    }
  }

  const prompt = buildPrompt({
    templateId,
    userInput: message,
    campaignName: campaign.name,
    fileContext,
  })

  sendSessionMessage(active, prompt)
  db.ai.touchConversation(conversationId)

  return { success: true }
})
