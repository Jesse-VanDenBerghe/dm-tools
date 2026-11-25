import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import type { TimelineEvent } from '~/server/utils/db'
import { useRecapTimeline } from '~/composables/useRecapTimeline'

const addedEvent: TimelineEvent = {
  id: 3, sessionId: 42, eventType: 'free_note', content: 'The bridge collapsed',
  editedContent: null, deleted: false, entityRef: null, beatId: null, noteKind: 'note',
  sceneSlug: null, metadata: null, followUpId: null, createdAt: '2026-10-01 20:00:00',
}

describe('recap timeline', () => {
  let api: { get: ReturnType<typeof vi.fn>; post: ReturnType<typeof vi.fn>; put: ReturnType<typeof vi.fn> }

  beforeEach(() => {
    api = {
      get: vi.fn(async () => []),
      post: vi.fn(async () => addedEvent),
      put: vi.fn(),
    }
    vi.stubGlobal('ref', ref)
    vi.stubGlobal('computed', (getter: () => unknown) => getter())
    vi.stubGlobal('useApi', () => api)
  })

  afterEach(() => vi.unstubAllGlobals())

  it('inserts a missed moment before the selected event and updates local state', async () => {
    const timeline = useRecapTimeline(42)
    const preceding: TimelineEvent = { ...addedEvent, id: 1, content: 'First' }
    const following: TimelineEvent = { ...addedEvent, id: 2, content: 'Second' }
    api.get.mockResolvedValueOnce([preceding, following]).mockResolvedValue([])
    await timeline.refresh()

    await timeline.addEvent('The bridge collapsed', following.id)

    expect(api.post).toHaveBeenCalledWith('/api/sessions/42/timeline', {
      eventType: 'free_note',
      content: 'The bridge collapsed',
      noteKind: 'note',
      insertBeforeEventId: following.id,
    })
    expect(timeline.events.value.map(event => event.content)).toEqual(['First', 'The bridge collapsed', 'Second'])
    expect(timeline.eventEntities.value[addedEvent.id]).toEqual([])
  })

  it('persists a reordered timeline and restores the prior order on failure', async () => {
    const timeline = useRecapTimeline(42)
    const first: TimelineEvent = { ...addedEvent, id: 1, content: 'First' }
    const second: TimelineEvent = { ...addedEvent, id: 2, content: 'Second' }
    api.get.mockResolvedValueOnce([first, second]).mockResolvedValue([])
    await timeline.refresh()

    await timeline.reorderEvents([second.id, first.id])

    expect(api.put).toHaveBeenCalledWith('/api/sessions/42/timeline/order', { eventIds: [2, 1] })
    expect(timeline.events.value.map(event => event.id)).toEqual([2, 1])

    api.put.mockRejectedValueOnce(new Error('Save failed'))
    await expect(timeline.reorderEvents([first.id, second.id])).rejects.toThrow('Save failed')
    expect(timeline.events.value.map(event => event.id)).toEqual([2, 1])
  })
})
