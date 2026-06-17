const SECTION_MAP: Record<string, string> = {
  'Read-Aloud': 'readAloud',
  'Description': 'description',
  'DM Notes': 'dmNotes',
  'Challenge': 'challenge',
  'Outcomes': 'outcomes',
}

const KEY_TO_HEADER: Record<string, string> = {
  readAloud: 'Read-Aloud',
  description: 'Description',
  dmNotes: 'DM Notes',
  challenge: 'Challenge',
  outcomes: 'Outcomes',
}

const SECTION_ORDER = ['readAloud', 'description', 'dmNotes', 'challenge', 'outcomes']

export interface SceneSections {
  readAloud: string
  description: string
  dmNotes: string
  challenge: string
  outcomes: string
}

export function parseSceneSections(body: string): SceneSections {
  const sections: SceneSections = { readAloud: '', description: '', dmNotes: '', challenge: '', outcomes: '' }
  if (!body.trim()) return sections

  const headerPattern = /^## (.+)$/gm
  const matches: Array<{ key: string; start: number; headerEnd: number }> = []
  let match: RegExpExecArray | null

  while ((match = headerPattern.exec(body)) !== null) {
    const headerText = match[1].trim()
    const key = SECTION_MAP[headerText]
    if (key) {
      matches.push({ key, start: match.index, headerEnd: match.index + match[0].length })
    }
  }

  for (let i = 0; i < matches.length; i++) {
    const contentStart = matches[i].headerEnd
    const contentEnd = i + 1 < matches.length ? matches[i + 1].start : body.length
    const content = body.slice(contentStart, contentEnd).trim()
    sections[matches[i].key as keyof SceneSections] = content
  }

  return sections
}

export function serializeSceneSections(sections: SceneSections): string {
  const parts: string[] = []

  for (const key of SECTION_ORDER) {
    const content = sections[key as keyof SceneSections]
    if (content) {
      parts.push(`## ${KEY_TO_HEADER[key]}\n${content}`)
    }
  }

  return parts.join('\n\n')
}
