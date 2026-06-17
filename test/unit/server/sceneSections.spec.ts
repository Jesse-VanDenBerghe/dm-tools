import { describe, it, expect } from 'vitest'
import { parseSceneSections, serializeSceneSections } from '../../../server/utils/sceneSections'

describe('parseSceneSections', () => {
  it('parses all five sections', () => {
    const body = `## Read-Aloud
You step into the dim tavern.

## Description
The village gate looms ahead.

## DM Notes
Bandits are hidden.

## Challenge
- 1x Bandit Captain

## Outcomes
- Fight or flee`

    const result = parseSceneSections(body)
    expect(result.readAloud).toBe('You step into the dim tavern.')
    expect(result.description).toBe('The village gate looms ahead.')
    expect(result.dmNotes).toBe('Bandits are hidden.')
    expect(result.challenge).toBe('- 1x Bandit Captain')
    expect(result.outcomes).toBe('- Fight or flee')
  })

  it('returns empty strings for missing sections', () => {
    const result = parseSceneSections('## Description\nSome text')
    expect(result.readAloud).toBe('')
    expect(result.description).toBe('Some text')
    expect(result.dmNotes).toBe('')
    expect(result.challenge).toBe('')
    expect(result.outcomes).toBe('')
  })

  it('handles empty body', () => {
    const result = parseSceneSections('')
    expect(result.readAloud).toBe('')
    expect(result.description).toBe('')
    expect(result.dmNotes).toBe('')
    expect(result.challenge).toBe('')
    expect(result.outcomes).toBe('')
  })

  it('preserves multiline content within sections', () => {
    const body = `## DM Notes
Line one.

Line two.

Line three.`

    const result = parseSceneSections(body)
    expect(result.dmNotes).toBe('Line one.\n\nLine two.\n\nLine three.')
  })
})

describe('serializeSceneSections', () => {
  it('serializes all non-empty sections', () => {
    const result = serializeSceneSections({
      readAloud: 'Read this aloud',
      description: 'Desc text',
      dmNotes: 'Notes here',
      challenge: '',
      outcomes: 'Win or lose',
    })
    expect(result).toBe('## Read-Aloud\nRead this aloud\n\n## Description\nDesc text\n\n## DM Notes\nNotes here\n\n## Outcomes\nWin or lose')
  })

  it('skips empty sections', () => {
    const result = serializeSceneSections({
      readAloud: '',
      description: 'Only this',
      dmNotes: '',
      challenge: '',
      outcomes: '',
    })
    expect(result).toBe('## Description\nOnly this')
  })

  it('returns empty string when all sections empty', () => {
    const result = serializeSceneSections({
      readAloud: '',
      description: '',
      dmNotes: '',
      challenge: '',
      outcomes: '',
    })
    expect(result).toBe('')
  })
})
