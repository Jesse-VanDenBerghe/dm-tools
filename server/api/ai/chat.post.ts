import type { Database } from '~/server/utils/db'
import type { Campaign } from '~/server/utils/appDb'
import type { VaultService } from '~/server/utils/vault'
import type { SseEvent } from '~/server/utils/cliManager'
import { startSession, getActiveSession, buildSystemPrompt, buildUserMessage, sendSessionMessage, getFileCategory, type PartyMember } from '~/server/utils/aiSessionManager'
import { getConfiguredAiModel, getConfiguredAiProvider } from '~/server/utils/aiSettings'
import { buildMultiEntityContext, formatEntityContextForPrompt, type PreloadedEntityBundle } from '~/server/utils/entityContext'
import { uploadManager } from '~/server/api/ai/upload.post'
import { ENTITY_TYPES } from '~/server/utils/entityTypes'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const campaign = event.context.campaign as Campaign
  const vault = event.context.vault as VaultService
  const body = await readBody(event)
  const { conversationId, message, templateId, fileId, imageId } = body
  // @-mentions from the chat input; anything malformed is dropped, not trusted
  const mentions: Array<{ entityType: string; entitySlug: string; name: string }> = (Array.isArray(body.mentions) ? body.mentions : [])
    .filter((m: unknown): m is { entityType: string; entitySlug: string; name: string } => {
      const v = m as Record<string, unknown> | null
      return !!v && ENTITY_TYPES.includes(String(v.entityType)) && typeof v.entitySlug === 'string' && /^[\w-]+$/.test(v.entitySlug) && typeof v.name === 'string'
    })
    .slice(0, 20)
    .map((m: { entityType: string; entitySlug: string; name: string }) => ({ entityType: m.entityType, entitySlug: m.entitySlug, name: m.name.replace(/[\n\]]/g, ' ').slice(0, 80) }))

  const rawActive = body.activeEntity as Record<string, unknown> | null | undefined
  const activeEntity = rawActive
    && ENTITY_TYPES.includes(String(rawActive.entityType))
    && typeof rawActive.entitySlug === 'string'
    && /^[\w-]+$/.test(rawActive.entitySlug)
    ? { entityType: String(rawActive.entityType), entitySlug: rawActive.entitySlug }
    : null

  if (!conversationId || !message) {
    throw createError({ statusCode: 400, statusMessage: 'Missing required fields: conversationId, message' })
  }

  const conversation = db.ai.getConversation(conversationId)
  if (!conversation) {
    throw createError({ statusCode: 404, statusMessage: `Conversation not found: ${conversationId}` })
  }

  const provider = conversation.cliSessionId ? conversation.provider : getConfiguredAiProvider()
  if (!conversation.cliSessionId && provider !== conversation.provider) {
    db.ai.updateConversation(conversationId, { provider })
  }
  const model = getConfiguredAiModel(provider)

  let active = getActiveSession(campaign.slug)

  if (!active || active.conversationId !== conversationId || active.provider !== provider) {
    active = startSession({
      campaignSlug: campaign.slug,
      conversationId,
      provider,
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

  let partyRoster: PartyMember[] = []
  try {
    const pcs = await vault.listEntities('pc')
    partyRoster = pcs.map(pc => ({
      name: String(pc.data.name ?? pc.slug),
      player: pc.data.player ? String(pc.data.player) : undefined,
      heritage: pc.data.heritage ? String(pc.data.heritage) : undefined,
      community: pc.data.community ? String(pc.data.community) : undefined,
      class: pc.data.class ? String(pc.data.class) : undefined,
      subclass: pc.data.subclass ? String(pc.data.subclass) : undefined,
      level: pc.data.level != null ? Number(pc.data.level) : undefined,
      max_hp: pc.data.max_hp != null ? Number(pc.data.max_hp) : undefined,
      max_stress: pc.data.max_stress != null ? Number(pc.data.max_stress) : undefined,
      armor_slots: pc.data.armor_slots != null ? Number(pc.data.armor_slots) : undefined,
      notes: pc.data.notes ? String(pc.data.notes) : undefined,
    }))
  } catch {
    // no pc entities yet
  }

  const preloadTargets: Array<{ entityType: string; slug: string; source: 'mentioned' | 'viewing' }> = [
    ...mentions.map(m => ({ entityType: m.entityType, slug: m.entitySlug, source: 'mentioned' as const })),
    ...(activeEntity ? [{ entityType: activeEntity.entityType, slug: activeEntity.entitySlug, source: 'viewing' as const }] : []),
  ]
  let bundles: PreloadedEntityBundle[] = []
  if (preloadTargets.length > 0) {
    try {
      bundles = await buildMultiEntityContext(vault, preloadTargets)
    } catch (err) {
      console.warn('[quill] Failed to preload entity context:', err)
    }
  }
  const loadedKeys = new Set(bundles.map(b => `${b.entity.entityType}/${b.entity.slug}`))
  const unresolvedMentions = mentions.filter(m => !loadedKeys.has(`${m.entityType}/${m.entitySlug}`))
  const entityContext = formatEntityContextForPrompt(bundles)

  const systemPrompt = buildSystemPrompt({ campaignName: campaign.name, partyRoster, state: await sessionState(db, vault) })
  const prompt = buildUserMessage({ templateId, userInput: message, campaignName: campaign.name, fileContext, mentions: unresolvedMentions, entityContext })

  let onEvent: ((sseEvent: SseEvent) => void) | undefined
  if (provider === 'agy') {
    const storedUserContent = fileContext
      ? buildUserMessage({ userInput: message, campaignName: campaign.name, fileContext })
      : String(message)
    db.ai.addMessage({ conversationId, role: 'user', content: storedUserContent })

    const PROPOSAL_TOOLS = new Set(['propose_entity_update', 'propose_stat_block', 'propose_pc'])
    let assistantText = ''
    const flushAssistant = () => {
      if (!assistantText) return
      db.ai.addMessage({ conversationId, role: 'assistant', content: assistantText })
      assistantText = ''
    }
    onEvent = (sseEvent) => {
      if (sseEvent.type === 'text' && sseEvent.content) {
        assistantText += sseEvent.content
      } else if (sseEvent.type === 'tool_call') {
        flushAssistant()
        const toolName = sseEvent.tool ?? ''
        const args = sseEvent.args ?? {}
        const content = PROPOSAL_TOOLS.has(toolName)
          ? `Proposing changes to ${args.entityType ?? args.kind ?? 'pc'}/${args.slug}`
          : `Using ${toolName}`
        db.ai.addMessage({ conversationId, role: 'tool', content, tool: toolName, args })
      } else if (sseEvent.type === 'proposal' && sseEvent.proposalId !== undefined) {
        flushAssistant()
        db.ai.addMessage({ conversationId, role: 'proposal', content: '', proposalId: sseEvent.proposalId })
      } else if (sseEvent.type === 'beat_change' && sseEvent.beatChange) {
        flushAssistant()
        db.ai.addMessage({ conversationId, role: 'beat_change', content: '', args: sseEvent.beatChange as unknown as Record<string, unknown> })
      } else if (sseEvent.type === 'done' || sseEvent.type === 'error') {
        flushAssistant()
      }
    }
  }

  sendSessionMessage(active, prompt, {
    systemPrompt,
    model,
    onSessionId: id => db.ai.updateConversation(conversationId, { cliSessionId: id }),
    onEvent,
  })
  db.ai.touchConversation(conversationId)

  return { success: true }
})

/** One or two lines on where the campaign stands, so Quill knows which session "this session" means. */
async function sessionState(db: Database, vault: VaultService): Promise<string> {
  const sessions = db.listSessions()
  const session = sessions.find(s => s.phase === 'run')
    ?? sessions.filter(s => s.phase === 'prep' || s.phase === 'ready').at(-1)
  if (!session) return 'No session is running or being prepared.'
  const title = session.title || session.vaultSessionSlug || 'Untitled session'
  let scene = ''
  if (session.activeSceneSlug) {
    try { scene = String((await vault.readEntity('scene', session.activeSceneSlug)).data.name ?? session.activeSceneSlug) } catch { scene = session.activeSceneSlug }
  }
  const lines = [`${session.phase === 'run' ? 'Running' : 'Next up'}: session "${title}" (session id ${session.id}, phase ${session.phase}).`]
  if (scene) lines.push(`Active scene: ${scene} (slug ${session.activeSceneSlug}).`)
  if (session.phase === 'run' && db.getCombatState(session.id)?.active) lines.push('A combat is in progress.')
  return lines.join('\n')
}
