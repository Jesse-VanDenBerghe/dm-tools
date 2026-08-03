import { runCliMessage, terminateCliProcess, type SseEvent } from './cliManager'
import { loadTemplate, populateTemplate } from './promptTemplates'
import { join } from 'path'
import type { ChildProcess } from 'child_process'

export interface PartyMember {
  name: string
  player?: string
  heritage?: string
  community?: string
  class?: string
  subclass?: string
  level?: number
  max_hp?: number
  max_stress?: number
  armor_slots?: number
  notes?: string
}

export function formatPartyRoster(party: PartyMember[]): string {
  if (!party.length) return ''
  const lines = party.map(pc => {
    const parts: string[] = [pc.name]
    if (pc.heritage) parts.push(pc.heritage)
    if (pc.class) parts.push(pc.class)
    if (pc.subclass) parts.push(`(${pc.subclass})`)
    if (pc.level != null) parts.push(`Level ${pc.level}`)
    if (pc.max_hp != null) parts.push(`${pc.max_hp} HP`)
    if (pc.max_stress != null) parts.push(`${pc.max_stress} Stress`)
    if (pc.armor_slots != null) parts.push(`${pc.armor_slots} Armor`)
    let line = `- ${parts.join(', ')}`
    if (pc.player) line += ` [Player: ${pc.player}]`
    if (pc.notes) line += ` -- ${pc.notes}`
    return line
  })
  return `## Party\n${lines.join('\n')}`
}

interface ActiveSession {
  activeProcess: ChildProcess | null
  conversationId: number
  resumeSessionId: string | null
  listeners: Array<(event: SseEvent) => void>
  eventBuffer: SseEvent[]
}

const activeSessions = new Map<string, ActiveSession>()

const PROMPTS_DIR = join(process.cwd(), 'server', 'prompts')

export function getActiveSession(campaignSlug: string): ActiveSession | undefined {
  return activeSessions.get(campaignSlug)
}

export function addSessionListener(session: ActiveSession, listener: (event: SseEvent) => void): void {
  for (const buffered of session.eventBuffer) {
    listener(buffered)
  }
  session.eventBuffer = []
  session.listeners.push(listener)
}

export function startSession(opts: {
  campaignSlug: string
  conversationId: number
  resumeSessionId?: string
}): ActiveSession {
  const existing = activeSessions.get(opts.campaignSlug)
  if (existing?.activeProcess) {
    terminateCliProcess(existing.activeProcess)
  }

  const session: ActiveSession = {
    activeProcess: null,
    conversationId: opts.conversationId,
    resumeSessionId: opts.resumeSessionId ?? null,
    listeners: [],
    eventBuffer: [],
  }

  activeSessions.set(opts.campaignSlug, session)
  return session
}

export function dispatchEvent(session: ActiveSession, event: SseEvent): void {
  if (session.listeners.length === 0) {
    session.eventBuffer.push(event)
  } else {
    for (const listener of session.listeners) {
      listener(event)
    }
  }
}

export function sendSessionMessage(session: ActiveSession, prompt: string): void {
  if (session.activeProcess) {
    terminateCliProcess(session.activeProcess)
  }

  session.eventBuffer = []

  session.activeProcess = runCliMessage({
    prompt,
    resumeSessionId: session.resumeSessionId ?? undefined,
    onEvent: (event) => {
      if (event.type === 'done' && event.sessionId) {
        session.resumeSessionId = event.sessionId
      }
      if (event.type === 'done') {
        session.activeProcess = null
      }
      dispatchEvent(session, event)
    },
  })
}

export type FileCategory = 'image' | 'pdf' | 'text'

export function getFileCategory(mimeType: string): FileCategory {
  if (mimeType.startsWith('image/')) return 'image'
  if (mimeType === 'application/pdf') return 'pdf'
  return 'text'
}

export function buildPrompt(opts: {
  templateId?: string
  userInput: string
  campaignName: string
  partyRoster?: PartyMember[]
  fileContext?: { id: string; filename: string; path: string; type: FileCategory }
}): string {
  const tplId = opts.templateId || 'freeform'
  const tpl = loadTemplate(tplId, PROMPTS_DIR)
  let prompt = populateTemplate(tpl.body, {
    campaign_name: opts.campaignName,
    user_input: opts.userInput,
  })
  if (opts.partyRoster?.length) {
    prompt += `\n\n${formatPartyRoster(opts.partyRoster)}`
  }
  prompt += `\n\nIMPORTANT: When writing wikilinks in entity bodies or frontmatter, always use the entity's display name, NOT the slug. For example, write [[Mother Tusk]] not [[mother-tusk]], and [[Icewind Dale]] not [[icewind-dale]]. The slug field is only used for API routing -- wikilinks must use the human-readable name to match the filename in the vault.`
  if (opts.fileContext) {
    const { id, filename, path, type } = opts.fileContext
    if (type === 'image') {
      prompt += `\n\n[Attached image: "${filename}" at ${path} (upload ID: ${id}). You can reference this ID in attachImage.sourceId when proposing entity updates.]`
    } else if (type === 'pdf') {
      prompt += `\n\n[Attached PDF: "${filename}" at ${path} (upload ID: ${id}). Read this file to answer the user's question.]`
    } else {
      prompt += `\n\n[Attached file: "${filename}" at ${path} (upload ID: ${id}). Read this file to answer the user's question.]`
    }
  }
  return prompt
}
