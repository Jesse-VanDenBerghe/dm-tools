import { describe, expect, it } from 'vitest'
import type { Session } from '~/server/utils/db'
import { collectSceneEntities, pickNextSession, sessionLabel, sessionSceneSlugs } from '~/server/utils/nextSession'

const s = (id: number, phase: Session['phase'], extra: Partial<Session> = {}) =>
  ({ id, phase, vaultSessionSlug: `s${id}`, title: null, sessionNumber: null, ...extra }) as Session

describe('nextSession', () => {
  it('picks ready, then prep, then run; never played sessions', () => {
    expect(pickNextSession([s(1, 'finished'), s(2, 'prep'), s(3, 'ready')])?.id).toBe(3)
    expect(pickNextSession([s(1, 'recap'), s(2, 'prep'), s(4, 'prep')])?.id).toBe(2)
    expect(pickNextSession([s(1, 'finished'), s(2, 'run')])?.id).toBe(2)
    expect(pickNextSession([s(1, 'finished'), s(2, 'recap')])).toBeNull()
  })

  it('labels by title, number, then slug', () => {
    expect(sessionLabel(s(1, 'prep', { title: 'The Heist' }))).toBe('The Heist')
    expect(sessionLabel(s(1, 'prep', { sessionNumber: 7 }))).toBe('Session 7')
    expect(sessionLabel(s(1, 'prep'))).toBe('s1')
  })

  it('collects attachments and linked NPCs', async () => {
    const scenes = [
      { slug: 'a', data: { adversaries: [{ slug: 'drake', count: 2 }, { slug: 'guard', count: 1, type: 'npc' }], environments: ['swamp'] }, body: 'Meets [[Old Tom]] and [[Bob|the baker]] at [[Town]].' },
      { slug: 'b', data: { adversaries: [{ slug: 'drake', count: 1 }], hook: '[[Old Tom]]' }, body: '' },
    ]
    const npcByName: Record<string, string> = { 'Old Tom': 'old-tom', Bob: 'bob' }
    const r = await collectSceneEntities(scenes, async n => npcByName[n] ?? null)
    expect(r).toEqual({ adversaries: ['drake'], environments: ['swamp'], npcs: ['guard', 'old-tom', 'bob'] })
  })
})

describe('sessionSceneSlugs', () => {
  it('takes flow scene blocks in order, then attached scenes not already there', () => {
    const flow = [
      { blockType: 'scene', sceneSlug: 'b', sortOrder: 2 },
      { blockType: 'beat', sceneSlug: null, sortOrder: 0 },
      { blockType: 'scene', sceneSlug: 'a', sortOrder: 1 },
    ]
    expect(sessionSceneSlugs(flow, [{ sceneSlug: 'a' }, { sceneSlug: 'c' }])).toEqual(['a', 'b', 'c'])
    expect(sessionSceneSlugs([], [{ sceneSlug: 'x' }])).toEqual(['x'])
  })
})
