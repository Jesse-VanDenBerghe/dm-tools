import type { Database } from '~/server/utils/db'
import type { VaultService } from '~/server/utils/vault'

export default defineEventHandler(async (event) => {
  const db = event.context.db as Database
  const vault = event.context.vault as VaultService
  const id = Number(getRouterParam(event, 'id'))

  const session = db.getSession(id)
  if (!session) {
    throw createError({ statusCode: 404, statusMessage: `Session not found: ${id}` })
  }

  const recap = db.getSessionRecap(id)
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

  const frontmatter = {
    session: id,
    date: new Date().toISOString().split('T')[0],
    status: 'finished',
  }

  await vault.writeSessionFile(session.vaultSessionSlug, frontmatter, sections.join('\n'))
  db.finishSession(id)

  return { ok: true }
})
