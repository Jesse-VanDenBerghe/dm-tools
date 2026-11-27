import { describe, expect, it } from 'vitest'
import { formatTimelineForAi } from '~/server/utils/recapUtils'
import type { TimelineEvent } from '~/server/utils/db'

let nextId = 1
const ev = (eventType: string, content: string): TimelineEvent => ({
  id: nextId++, sessionId: 1, eventType, content, editedContent: null, deleted: false, entityRef: null,
  beatId: null, noteKind: null, sceneSlug: null, metadata: null, followUpId: null, createdAt: '2026-11-25 20:00:00',
})

describe('formatTimelineForAi', () => {
  it('keeps only the story: no HP, Fear, rolls or feature mechanics, fights as a start and an end', () => {
    const linked = { getTimelineEventEntities: (id: number) => id === found.id ? [{ eventId: id, entityType: 'item', entitySlug: 'the-wight-stone' }] : [] }
    const found = ev('note_reveal', 'Is found')
    const text = formatTimelineForAi(linked, [
      ev('scene_activated', 'Act Five: The Raising'),
      ev('fear_changed', 'Fear gained: 1 → 2'),
      ev('combat_started', 'Combat started'),
      ev('combatant_changed', 'Þorkell: HP 3 → 4'),
      ev('combat_attack', 'Varian -> Þorkell · Attack · severe outcome · 3 HP lost'),
      ev('combat_action', 'Kolbeinn · Dig Two Graves -> Barnacle · Attack d20+2 vs Evasion'),
      ev('combatant_down', 'Þorkell is down — an arrow to the neck'),
      ev('free_note', 'The stone cracks'),
      ev('combat_ended', 'Combat ended · Round 3 · Fear 7'),
      ev('combatant_changed', 'Barnacle: HP 2 → 3'),
      ev('countdown_reset', 'Raising reset: 3 → 0/6'),
      found,
    ])
    expect(text).toContain('Is found [linked: item the-wight-stone]')
    for (const gone of ['HP', 'Fear', 'severe', 'd20', 'Round', 'reset']) expect(text).not.toContain(gone)
    for (const kept of ['Scene Start: Act Five', 'A fight breaks out', 'Þorkell is down — an arrow to the neck', 'The stone cracks', 'The fight ends']) {
      expect(text).toContain(kept)
    }
  })
})

describe('withoutStatParts', () => {
  it('drops HP, Stress, Armor, Fear and Hope parts but never the who and what', async () => {
    const { withoutStatParts } = await import('~/utils/narrativeTimeline')
    expect(withoutStatParts('Khari Nix -> Kolbeinn the Black · Attack · severe outcome · 3 HP lost · Armor used · 1 Fear spent')).toBe('Khari Nix -> Kolbeinn the Black · Attack · severe outcome')
    expect(withoutStatParts('Leader · Rally -> Whelp · Leader marks 1 Stress · Spotlight: Whelp · Gain 1 Fear · Whelp is Restrained')).toBe('Leader · Rally -> Whelp · Spotlight: Whelp · Whelp is Restrained')
    expect(withoutStatParts('Wraith · Fear Aura -> Barnacle')).toBe('Wraith · Fear Aura -> Barnacle')
  })
})
