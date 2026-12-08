import { describe, expect, it } from 'vitest'
import {
  BEAT_CHANGE_TOOLS,
  beatChangeFromToolArgs,
  beatChangeLabels,
  isBeatChangeTool,
  normalizeToolName,
} from '~/utils/beatChange'

describe('beatChange helpers', () => {
  it('normalizes mcp-prefixed tool names and identifies all 9 mutating beat/outcome tools', () => {
    expect(normalizeToolName('mcp__dm-tools__update_scene_beat')).toBe('update_scene_beat')
    expect(normalizeToolName('create_scene_beat')).toBe('create_scene_beat')
    expect(BEAT_CHANGE_TOOLS.size).toBe(9)

    for (const tool of BEAT_CHANGE_TOOLS) {
      expect(isBeatChangeTool(tool)).toBe(true)
      expect(isBeatChangeTool(`mcp__dm-tools__${tool}`)).toBe(true)
    }

    expect(isBeatChangeTool('list_scene_beats')).toBe(false)
    expect(isBeatChangeTool('propose_entity_update')).toBe(false)
    expect(isBeatChangeTool(undefined)).toBe(false)
  })

  it('builds fallback payloads from tool args for creates, updates, and deletes', () => {
    expect(beatChangeFromToolArgs('create_scene_beat', {
      sceneSlug: 'scene-4',
      description: 'The chandelier drops',
      anchorHeader: 'Climax',
      sortOrder: 2,
    })).toEqual({
      action: 'create',
      kind: 'beat',
      sceneSlug: 'scene-4',
      after: { description: 'The chandelier drops', anchorHeader: 'Climax', sortOrder: 2 },
    })

    expect(beatChangeFromToolArgs('mcp__dm-tools__update_scene_beat', {
      sceneSlug: 'scene-4',
      beatId: 9,
      description: 'Updated text',
      anchorHeader: null,
    })).toEqual({
      action: 'update',
      kind: 'beat',
      sceneSlug: 'scene-4',
      after: { id: 9, description: 'Updated text', anchorHeader: null },
    })

    expect(beatChangeFromToolArgs('delete_scene_beat', {
      sceneSlug: 'scene-4',
      beatId: 9,
      confirm: true,
    })).toEqual({
      action: 'delete',
      kind: 'beat',
      sceneSlug: 'scene-4',
      before: { id: 9 },
    })

    expect(beatChangeFromToolArgs('create_beat_outcome', {
      sceneSlug: 'scene-4',
      beatId: 9,
      description: 'Guard runs off',
    })).toEqual({
      action: 'create',
      kind: 'beat_outcome',
      sceneSlug: 'scene-4',
      after: { id: 9, description: 'Guard runs off' },
    })

    expect(beatChangeFromToolArgs('update_beat_outcome', {
      sceneSlug: 'scene-4',
      beatId: 9,
      outcomeId: 14,
      description: 'Guard trips into the barrel',
    })).toEqual({
      action: 'update',
      kind: 'beat_outcome',
      sceneSlug: 'scene-4',
      after: { id: 14, description: 'Guard trips into the barrel' },
    })

    expect(beatChangeFromToolArgs('delete_beat_outcome', {
      sceneSlug: 'scene-4',
      beatId: 9,
      outcomeId: 14,
    })).toEqual({
      action: 'delete',
      kind: 'beat_outcome',
      sceneSlug: 'scene-4',
      before: { id: 14 },
    })

    expect(beatChangeFromToolArgs('create_scene_outcome', {
      sceneSlug: 'scene-4',
      title: 'Truce struck',
      description: 'Hale buys a round',
    })).toEqual({
      action: 'create',
      kind: 'scene_outcome',
      sceneSlug: 'scene-4',
      after: { title: 'Truce struck', description: 'Hale buys a round' },
    })

    expect(beatChangeFromToolArgs('update_scene_outcome', {
      sceneSlug: 'scene-4',
      outcomeId: 5,
      title: 'Bitter truce',
    })).toEqual({
      action: 'update',
      kind: 'scene_outcome',
      sceneSlug: 'scene-4',
      after: { id: 5, title: 'Bitter truce' },
    })

    expect(beatChangeFromToolArgs('delete_scene_outcome', {
      sceneSlug: 'scene-4',
      outcomeId: 5,
    })).toEqual({
      action: 'delete',
      kind: 'scene_outcome',
      sceneSlug: 'scene-4',
      before: { id: 5 },
    })

    expect(beatChangeFromToolArgs('update_scene_beat', { beatId: 1 })).toBeNull()
    expect(beatChangeFromToolArgs('list_scene_beats', { sceneSlug: 'scene-4' })).toBeNull()
  })

  it('formats labels cleanly', () => {
    expect(beatChangeLabels({ action: 'create', kind: 'beat', sceneSlug: 's1' })).toEqual({ kindLabel: 'Scene beat', actionLabel: 'Added' })
    expect(beatChangeLabels({ action: 'update', kind: 'beat_outcome', sceneSlug: 's1' })).toEqual({ kindLabel: 'Beat outcome', actionLabel: 'Updated' })
    expect(beatChangeLabels({ action: 'delete', kind: 'scene_outcome', sceneSlug: 's1' })).toEqual({ kindLabel: 'Scene outcome', actionLabel: 'Removed' })
  })
})
