import type { Database } from '~/server/utils/db'
import type { Campaign } from '~/server/utils/appDb'
import type { VaultService } from '~/server/utils/vault'
import { getActiveSession, dispatchEvent } from '~/server/utils/aiSessionManager'
import { validateStatBlockChanges } from '~/server/utils/encounterValidation'
import { validateProposalChanges } from '~/server/utils/proposalValidation'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const campaign = event.context.campaign as Campaign
  const body = await readBody(event)
  const { conversationId, entityType, slug, changes, reasoning, attachImage } = body

  if (!entityType || !slug || !changes) {
    throw createError({ statusCode: 400, statusMessage: 'Missing required fields: entityType, slug, changes' })
  }

  let parsed: unknown
  try {
    parsed = typeof changes === 'string' ? JSON.parse(changes) : changes
  } catch {
    throw createError({ statusCode: 400, statusMessage: 'changes must be valid JSON' })
  }
  let validated: ReturnType<typeof validateProposalChanges>
  try {
    validated = validateProposalChanges(parsed, Boolean(attachImage))
  } catch (err) {
    throw createError({ statusCode: 400, statusMessage: err instanceof Error ? err.message : 'Invalid proposal changes' })
  }
  await validateStatBlockChanges(event.context.vault as VaultService, entityType, slug, validated)

  const proposal = db.ai.createProposal({
    conversationId: conversationId ?? getActiveSession(campaign.slug)?.conversationId ?? null,
    entityType,
    slug,
    changes: typeof changes === 'string' ? changes : JSON.stringify(changes),
    reasoning: reasoning ?? '',
    attachImage: attachImage ?? undefined,
  })

  const active = getActiveSession(campaign.slug)
  if (active) {
    dispatchEvent(active, { type: 'proposal', proposalId: proposal.id })
  }

  return proposal
})
