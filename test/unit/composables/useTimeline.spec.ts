import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import type { TimelineEvent } from '~/server/utils/db'
import { useTimeline } from '~/composables/useTimeline'
import { useTimelineToasts, type TimelineToast } from '~/composables/useTimelineToasts'

const event = (id: number, extra: Partial<TimelineEvent> = {}): TimelineEvent => ({
  id, sessionId: 42, eventType: 'free_note', content: `Note ${id}`, editedContent: null, deleted: false,
  entityRef: null, beatId: null, noteKind: null, sceneSlug: null, metadata: null, followUpId: null,
  createdAt: '2026-09-30 16:00:00', ...extra,
})

describe('live timeline notifications', () => {
  const notices = ref<TimelineToast[]>([])
  let saved: TimelineEvent[]
  let api: { get: ReturnType<typeof vi.fn>; post: ReturnType<typeof vi.fn> }

  beforeEach(() => {
    saved = [event(1), event(2)]
    notices.value = []
    api = { get: vi.fn(async () => saved.map(item => ({ ...item }))), post: vi.fn(async () => event(3)) }
    vi.stubGlobal('ref', ref)
    vi.stubGlobal('useApi', () => api)
    vi.stubGlobal('useState', () => notices)
    vi.stubGlobal('useTimelineToasts', useTimelineToasts)
  })
  afterEach(() => vi.unstubAllGlobals())

  it('does not toast historical entries on initial load, only subsequent additions', async () => {
    const timeline = useTimeline(42, { notify: true })
    await timeline.refresh()
    expect(notices.value).toEqual([])
    saved.push(event(3, { eventType: 'combat_attack', content: 'Raider -> Hero · Claws · hit' }), event(4, { eventType: 'combatant_down' }))
    await timeline.refresh()
    expect(notices.value).toEqual([
      { id: '42:3', content: 'Raider -> Hero · Claws · hit' }, { id: '42:4', content: 'Note 4' },
    ])
    await timeline.refresh()
    expect(notices.value).toHaveLength(2)
  })

  it('toasts a successfully captured note immediately and does not repeat it on refresh', async () => {
    const timeline = useTimeline(42, { notify: true })
    await timeline.refresh()
    const result = await timeline.addEvent({ eventType: 'free_note', content: 'Note 3' })
    expect(result.id).toBe(3)
    expect(notices.value).toEqual([{ id: '42:3', content: 'Note 3' }])
    saved.push(event(3))
    await timeline.refresh()
    expect(timeline.events.value.map(item => item.id)).toEqual([1, 2, 3])
    expect(notices.value).toHaveLength(1)
  })

  it('never shows a success notice for failed writes or failed refreshes', async () => {
    const timeline = useTimeline(42, { notify: true })
    await timeline.refresh()
    api.post.mockRejectedValueOnce(new Error('Capture failed'))
    await expect(timeline.addEvent({ eventType: 'free_note', content: 'Not saved' })).rejects.toThrow('Capture failed')
    api.get.mockRejectedValueOnce(new Error('Load failed'))
    await expect(timeline.refresh()).rejects.toThrow('Load failed')
    expect(notices.value).toEqual([])
    expect(timeline.events.value.map(item => item.id)).toEqual([1, 2])
  })

  it('does not toast edits, deletions, restored entries, or entries outside Run', async () => {
    const timeline = useTimeline(42, { notify: true })
    await timeline.refresh()
    saved = [event(1, { editedContent: 'Updated' }), event(2, { deleted: true }), event(3, { deleted: true })]
    await timeline.refresh()
    saved = [event(1), event(2), event(3)]
    await timeline.refresh()
    expect(notices.value).toEqual([])
    const outsideRun = useTimeline(42)
    await outsideRun.refresh()
    saved.push(event(4))
    await outsideRun.refresh()
    await outsideRun.addEvent({ eventType: 'free_note', content: 'No toast here' })
    expect(notices.value).toEqual([])
  })

  it('deduplicates a direct-add response already observed by a simultaneous refresh', async () => {
    const timeline = useTimeline(42, { notify: true })
    await timeline.refresh()
    let resolveAdd!: (result: TimelineEvent) => void
    api.post.mockImplementationOnce(() => new Promise<TimelineEvent>(resolve => { resolveAdd = resolve }))
    const writing = timeline.addEvent({ eventType: 'free_note', content: 'Note 3' })
    saved.push(event(3))
    await timeline.refresh()
    resolveAdd(event(3))
    await writing
    expect(timeline.events.value.map(item => item.id)).toEqual([1, 2, 3])
    expect(notices.value).toHaveLength(1)
  })

  it('ignores stale overlapping refreshes and does not lose a newer captured note', async () => {
    const timeline = useTimeline(42, { notify: true })
    await timeline.refresh()
    let resolveOld!: (result: TimelineEvent[]) => void
    api.get.mockImplementationOnce(() => new Promise<TimelineEvent[]>(resolve => { resolveOld = resolve }))
    const oldRefresh = timeline.refresh()
    await timeline.addEvent({ eventType: 'free_note', content: 'Note 3' })
    resolveOld([event(1), event(2)])
    await oldRefresh
    expect(timeline.events.value.map(item => item.id)).toEqual([1, 2, 3])
    expect(notices.value).toHaveLength(1)
  })

  it('uses edited display text, session-scoped IDs, and supports dismissal', () => {
    const toasts = useTimelineToasts()
    toasts.added(event(1, { editedContent: 'Corrected note' }))
    toasts.added(event(1))
    toasts.added(event(1, { sessionId: 99 }))
    expect(notices.value).toEqual([{ id: '42:1', content: 'Corrected note' }, { id: '99:1', content: 'Note 1' }])
    toasts.dismiss('42:1')
    expect(notices.value).toEqual([{ id: '99:1', content: 'Note 1' }])
  })
})
