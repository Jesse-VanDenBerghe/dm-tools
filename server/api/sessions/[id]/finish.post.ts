import type { Database } from '~/server/utils/db'
import type { VaultService } from '~/server/utils/vault'

function slugify(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const vault = event.context.vault as VaultService
  const id = Number(getRouterParam(event, 'id'))

  const session = db.getSession(id)
  if (!session) {
    throw createError({ statusCode: 404, statusMessage: `Session not found: ${id}` })
  }

  const recap = db.getSessionRecap(id)
  const requiredSteps = ['timeline', 'followups', 'summary', 'threads', 'world']
  // With no open follow-ups there is nothing to triage, so that step counts as done.
  const noOpenFollowUps = db.listFollowUps({ sessionId: id, statuses: ['open'] }).length === 0
  if (!recap || !requiredSteps.every(step => recap.completedSteps.includes(step) || (step === 'followups' && noOpenFollowUps))) {
    throw createError({ statusCode: 409, statusMessage: 'Complete every recap step before finishing the session' })
  }
  const timeline = db.getTimelineEvents(id)
  const activeEvents = timeline.filter(e => !e.deleted)

  const timelineLines = activeEvents.map((e) => {
    const time = e.createdAt ? new Date(e.createdAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) : ''
    const text = e.editedContent ?? e.content
    const entityLinks = db.getTimelineEventEntities(e.id)
    const wikilinks = entityLinks.map(el => `[[${el.entitySlug}]]`).join(' ')
    return `- [${time}] ${text}${wikilinks ? ' ' + wikilinks : ''}`
  })

  const sections = [
    '## Recap\n',
    recap?.playerRecap ?? '_No recap written._',
    '\n## State\n',
    recap?.stateSnapshot ?? '_No state snapshot._',
    '\n## Timeline\n',
    ...timelineLines,
  ]

  const newSlug = (session.title && session.sessionNumber)
    ? `session-${session.sessionNumber}-${slugify(session.title)}`
    : session.vaultSessionSlug

  const frontmatter: Record<string, unknown> = {
    session: id,
    date: new Date().toISOString().split('T')[0],
    status: 'finished',
  }
  if (session.title) frontmatter.title = session.title

  await vault.writeSessionFile(newSlug, frontmatter, sections.join('\n'))

  if (newSlug !== session.vaultSessionSlug) {
    await vault.deleteSessionFile(session.vaultSessionSlug)
    db.updateVaultSlug(id, newSlug)
  }

  db.finishSession(id)
  db.clearTableReveal(id) // pings the TV so the art overlay goes away

  return { ok: true }
})
