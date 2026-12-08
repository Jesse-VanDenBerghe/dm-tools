export type BeatChangeAction = 'create' | 'update' | 'delete'
export type BeatChangeKind = 'beat' | 'beat_outcome' | 'scene_outcome'

export interface BeatChangeSnapshot {
  id?: number
  title?: string
  description?: string
  anchorHeader?: string | null
  sortOrder?: number
}

export interface BeatChangePayload {
  action: BeatChangeAction
  kind: BeatChangeKind
  sceneSlug: string
  beatDescription?: string
  before?: BeatChangeSnapshot
  after?: BeatChangeSnapshot
}

const TOOL_MAP: Record<string, { action: BeatChangeAction; kind: BeatChangeKind }> = {
  create_scene_beat: { action: 'create', kind: 'beat' },
  update_scene_beat: { action: 'update', kind: 'beat' },
  delete_scene_beat: { action: 'delete', kind: 'beat' },
  create_beat_outcome: { action: 'create', kind: 'beat_outcome' },
  update_beat_outcome: { action: 'update', kind: 'beat_outcome' },
  delete_beat_outcome: { action: 'delete', kind: 'beat_outcome' },
  create_scene_outcome: { action: 'create', kind: 'scene_outcome' },
  update_scene_outcome: { action: 'update', kind: 'scene_outcome' },
  delete_scene_outcome: { action: 'delete', kind: 'scene_outcome' },
}

export const BEAT_CHANGE_TOOLS = new Set(Object.keys(TOOL_MAP))

export function normalizeToolName(tool?: string): string {
  return (tool ?? '').replace(/^mcp__dm-tools__/, '')
}

export function isBeatChangeTool(tool?: string): boolean {
  return BEAT_CHANGE_TOOLS.has(normalizeToolName(tool))
}

function buildSnapshot(args: Record<string, unknown>, kind: BeatChangeKind): BeatChangeSnapshot {
  const snapshot: BeatChangeSnapshot = {}
  const rawId = kind === 'beat' ? args.beatId : (args.outcomeId ?? args.beatId)
  if (typeof rawId === 'number' && Number.isFinite(rawId)) snapshot.id = rawId
  if (typeof args.title === 'string') snapshot.title = args.title
  if (typeof args.description === 'string') snapshot.description = args.description
  if (args.anchorHeader === null || typeof args.anchorHeader === 'string') snapshot.anchorHeader = args.anchorHeader
  if (typeof args.sortOrder === 'number' && Number.isFinite(args.sortOrder)) snapshot.sortOrder = args.sortOrder
  return snapshot
}

/** Fallback builder for legacy or Claude CLI transcript rows that only hold tool name + args. */
export function beatChangeFromToolArgs(tool?: string, args?: Record<string, unknown>): BeatChangePayload | null {
  const meta = TOOL_MAP[normalizeToolName(tool)]
  if (!meta || !args) return null

  const sceneSlug = typeof args.sceneSlug === 'string' ? args.sceneSlug.trim() : ''
  if (!sceneSlug) return null

  const snap = buildSnapshot(args, meta.kind)
  if (meta.action === 'delete') {
    return {
      action: meta.action,
      kind: meta.kind,
      sceneSlug,
      ...(snap.id !== undefined ? { before: { id: snap.id } } : {}),
    }
  }

  return {
    action: meta.action,
    kind: meta.kind,
    sceneSlug,
    ...(Object.keys(snap).length ? { after: snap } : {}),
  }
}

export function beatChangeLabels(change: BeatChangePayload): { kindLabel: string; actionLabel: string } {
  const kindLabel = change.kind === 'beat'
    ? 'Scene beat'
    : change.kind === 'beat_outcome'
      ? 'Beat outcome'
      : 'Scene outcome'
  const actionLabel = change.action === 'create'
    ? 'Added'
    : change.action === 'update'
      ? 'Updated'
      : 'Removed'
  return { kindLabel, actionLabel }
}
