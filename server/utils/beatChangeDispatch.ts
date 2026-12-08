import { getHeader, type H3Event } from 'h3'
import type { Campaign } from './appDb'
import type { SceneBeat, SceneBeatOutcome, SceneOutcome } from './db'
import { dispatchEvent, getActiveSession } from './aiSessionManager'
import type { BeatChangePayload, BeatChangeSnapshot } from '../../utils/beatChange'

export function beatSnapshot(beat: SceneBeat): BeatChangeSnapshot {
  return {
    id: beat.id,
    description: beat.description,
    anchorHeader: beat.anchorHeader,
    sortOrder: beat.sortOrder,
  }
}

export function beatOutcomeSnapshot(outcome: SceneBeatOutcome): BeatChangeSnapshot {
  return {
    id: outcome.id,
    description: outcome.description,
    sortOrder: outcome.sortOrder,
  }
}

export function sceneOutcomeSnapshot(outcome: SceneOutcome): BeatChangeSnapshot {
  return {
    id: outcome.id,
    title: outcome.title,
    ...(outcome.description !== null ? { description: outcome.description } : {}),
    sortOrder: outcome.sortOrder,
  }
}

/** Broadcast a visual scene beat/outcome card to Quill's active chat stream when the mutation came from an MCP tool. */
export function emitQuillBeatChange(event: H3Event, beatChange: BeatChangePayload): void {
  if (!event.node?.req?.headers) return
  if (getHeader(event, 'x-quill-tool') !== '1') return
  const campaign = event.context?.campaign as Campaign | undefined
  if (!campaign) return
  const active = getActiveSession(campaign.slug)
  if (!active?.activeProcess) return
  dispatchEvent(active, { type: 'beat_change', beatChange })
}
