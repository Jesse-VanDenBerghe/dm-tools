import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createError } from 'h3'
import { createDatabase, type Database, type SceneBeat, type SceneBeatOutcome } from '~/server/utils/db'

describe('recording beat usage through the API', () => {
  let db: Database
  let sessionId: number
  let beat: SceneBeat
  let outcome: SceneBeatOutcome
  beforeEach(() => {
    db = createDatabase(':memory:')
    sessionId = db.createSession().id
    beat = db.createSceneBeat({ sceneSlug: 'ambush', description: 'The guide reveals a trap', anchorHeader: null, sortOrder: 0 })
    outcome = db.createBeatOutcome({ beatId: beat.id, description: 'The party flees', sortOrder: 0 })
    vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
    vi.stubGlobal('getRouterParam', () => String(sessionId))
    vi.stubGlobal('createError', createError)
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    db.close()
  })
  async function record(body: unknown) {
    vi.stubGlobal('readBody', async () => body)
    const { default: handler } = await import('../../../server/api/sessions/[id]/beat-usage/index.post')
    return handler({ context: { db } } as Parameters<typeof handler>[0])
  }

  it('records prepared outcomes with exactly one timeline entry linked to the beat and scene', async () => {
    const usage = await record({ beatId: beat.id, outcomeId: outcome.id })
    expect(usage).toMatchObject({ sessionId, beatId: beat.id, outcomeId: outcome.id })
    expect(db.getBeatUsage(sessionId)).toEqual([usage])
    expect(db.getTimelineEvents(sessionId)).toEqual([expect.objectContaining({
      eventType: 'beat_outcome', content: 'The guide reveals a trap -- The party flees', beatId: beat.id, sceneSlug: 'ambush',
    })])
  })

  it('records trimmed improvised outcomes in usage and the timeline', async () => {
    await record({ beatId: beat.id, customOutcome: '  The party negotiates  ' })
    expect(db.getBeatUsage(sessionId)[0]?.customOutcome).toBe('The party negotiates')
    expect(db.getTimelineEvents(sessionId)[0]?.content).toBe('The guide reveals a trap -- The party negotiates')
  })

  it('records a beat without an outcome', async () => {
    await record({ beatId: beat.id })
    expect(db.getTimelineEvents(sessionId)[0]).toMatchObject({ eventType: 'beat', content: beat.description })
  })

  it.each([
    null,
    {},
    { beatId: -1 },
    { beatId: 1.5 },
    { beatId: 999 },
    { beatId: 1, outcomeId: 999 },
    { beatId: 1, outcomeId: 1.5 },
    { beatId: 1, customOutcome: ' ' },
    { beatId: 1, customOutcome: 7 },
    { beatId: 1, outcomeId: 1, customOutcome: 'Fled' },
  ])('rejects invalid notes without writes: %j', async body => {
    await expect(record(body)).rejects.toThrow()
    expect(db.getBeatUsage(sessionId)).toEqual([])
    expect(db.getTimelineEvents(sessionId)).toEqual([])
  })

  it('rejects an outcome that belongs to another beat', async () => {
    const other = db.createSceneBeat({ sceneSlug: 'river', description: 'Cross the river', anchorHeader: null, sortOrder: 0 })
    const otherOutcome = db.createBeatOutcome({ beatId: other.id, description: 'Swam', sortOrder: 0 })
    await expect(record({ beatId: beat.id, outcomeId: otherOutcome.id })).rejects.toThrow('does not belong')
    expect(db.getBeatUsage(sessionId)).toEqual([])
  })

  it('rejects a missing session', async () => {
    vi.stubGlobal('getRouterParam', () => '999')
    await expect(record({ beatId: beat.id })).rejects.toThrow('Session not found')
  })

  it('rolls back usage when saving the timeline fails', async () => {
    vi.spyOn(db, 'addTimelineEvent').mockImplementation(() => { throw new Error('Timeline failed') })
    await expect(record({ beatId: beat.id, outcomeId: outcome.id })).rejects.toThrow('Timeline failed')
    expect(db.getBeatUsage(sessionId)).toEqual([])
    expect(db.getTimelineEvents(sessionId)).toEqual([])
  })
})
