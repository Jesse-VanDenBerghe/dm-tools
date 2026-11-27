import type { Database } from '~/server/utils/db'
import type { VaultService } from '~/server/utils/vault'

interface FieldDecision {
  field: string
  decision: 'accepted' | 'rejected'
  finalValue?: unknown
}

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const vault = event.context.vault as VaultService
  const id = Number(getRouterParam(event, 'id'))
  const body = await readBody(event)
  const { decisions, acceptImage } = body as { decisions: FieldDecision[]; acceptImage?: boolean }

  const proposal = db.ai.getProposal(id)
  if (!proposal) {
    throw createError({ statusCode: 404, statusMessage: `Proposal not found: ${id}` })
  }
  if (proposal.status !== 'pending') {
    throw createError({ statusCode: 400, statusMessage: 'Proposal already resolved' })
  }

  const accepted = decisions.filter(d => d.decision === 'accepted')
  const rejected = decisions.filter(d => d.decision === 'rejected')

  if (accepted.length > 0) {
    const changes: Array<{ field: string; new: unknown }> = JSON.parse(proposal.changes)
    let existingData: Record<string, unknown> = {}
    let existingBody = ''

    try {
      const entity = await vault.readEntity(proposal.entityType, proposal.slug)
      existingData = { ...entity.data }
      existingBody = entity.body
    } catch {
      // New entity -- start empty
    }

    for (const decision of accepted) {
      const change = changes.find(c => c.field === decision.field)
      if (!change) continue

      const value = decision.finalValue !== undefined ? decision.finalValue : change.new

      if (decision.field === 'body') {
        existingBody = value as string
      } else {
        existingData[decision.field] = value
      }
    }

    await vault.writeEntity(proposal.entityType, proposal.slug, existingData, existingBody)
    // like a stat block saved by hand: unfinished sessions' combat copies pick up the new features
    const type = proposal.entityType
    if (type === 'adversary' || type === 'npc' || type === 'environment') {
      db.syncTemplateActions(type, proposal.slug, (await vault.readEntity(type, proposal.slug)).data.actions)
    }
  }

  const hasImage = !!proposal.attachImage
  const imageAccepted = hasImage && acceptImage === true

  let status: 'accepted' | 'partial' | 'rejected'
  const totalAccepted = accepted.length + (imageAccepted ? 1 : 0)
  const totalRejected = rejected.length + (hasImage && !imageAccepted ? 1 : 0)
  if (totalAccepted === 0) status = 'rejected'
  else if (totalRejected === 0) status = 'accepted'
  else status = 'partial'

  if (imageAccepted) {
    try {
      const { uploadManager } = await import('~/server/api/ai/upload.post')
      const attachData = JSON.parse(proposal.attachImage)
      const resolved = uploadManager.resolve(attachData.sourceId)
      if (resolved) {
        await vault.attachImage(proposal.entityType, proposal.slug, resolved.path, attachData.filename)
      }
    } catch {
      // Image may have expired -- non-fatal
    }
  }

  db.ai.resolveProposal(id, status, JSON.stringify(decisions))
  return db.ai.getProposal(id)
})
