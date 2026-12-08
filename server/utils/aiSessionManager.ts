import { runCliMessage, terminateCliProcess, type AiProvider, type SseEvent } from './cliManager'
import { loadTemplate, populateTemplate } from './promptTemplates'
import { homedir } from 'os'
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
  provider: AiProvider
  resumeSessionId: string | null
  listeners: Array<(event: SseEvent) => void>
  eventBuffer: SseEvent[]
  onEvent?: (event: SseEvent) => void
}

const activeSessions = new Map<string, ActiveSession>()

const PROMPTS_DIR = join(process.cwd(), 'server', 'prompts')
const RULES_DIR = process.env.DAGGERHEART_LIBRARY || join(homedir(), 'Documents', 'Daggerheart_Library')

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
  provider?: AiProvider
  resumeSessionId?: string
}): ActiveSession {
  const existing = activeSessions.get(opts.campaignSlug)
  if (existing?.activeProcess) {
    terminateCliProcess(existing.activeProcess)
  }

  const session: ActiveSession = {
    activeProcess: null,
    conversationId: opts.conversationId,
    provider: opts.provider ?? 'claude',
    resumeSessionId: opts.resumeSessionId ?? null,
    listeners: [],
    eventBuffer: [],
    onEvent: undefined,
  }

  activeSessions.set(opts.campaignSlug, session)
  return session
}

export function dispatchEvent(session: ActiveSession, event: SseEvent): void {
  session.onEvent?.(event)
  if (session.listeners.length === 0) {
    session.eventBuffer.push(event)
  } else {
    for (const listener of session.listeners) {
      listener(event)
    }
  }
}

export function sendSessionMessage(session: ActiveSession, prompt: string, opts: {
  systemPrompt?: string
  model?: string
  /** persists the CLI session id (so the conversation resumes after a reload or restart) */
  onSessionId?: (id: string) => void
  onEvent?: (event: SseEvent) => void
} = {}): void {
  if (session.activeProcess) {
    terminateCliProcess(session.activeProcess)
  }

  session.eventBuffer = []
  session.onEvent = opts.onEvent

  const child: ChildProcess = runCliMessage({
    prompt,
    provider: session.provider,
    model: opts.model,
    resumeSessionId: session.resumeSessionId ?? undefined,
    systemPrompt: opts.systemPrompt,
    onSessionId: (id) => {
      if (session.activeProcess !== child) return
      session.resumeSessionId = id
      opts.onSessionId?.(id)
    },
    onEvent: (event) => {
      // a run replaced by a newer message must not end or feed the new one
      if (session.activeProcess !== child) return
      if (event.type === 'done') session.activeProcess = null
      dispatchEvent(session, event)
    },
  })
  session.activeProcess = child
}

export type FileCategory = 'image' | 'pdf' | 'text'

export function getFileCategory(mimeType: string): FileCategory {
  if (mimeType.startsWith('image/')) return 'image'
  if (mimeType === 'application/pdf') return 'pdf'
  return 'text'
}

/** Quill's standing instructions plus fresh campaign state; sent as the system prompt on every run. */
export function buildSystemPrompt(opts: { campaignName: string; partyRoster?: PartyMember[]; state: string }): string {
  return populateTemplate(loadTemplate('system', PROMPTS_DIR).body, {
    campaign_name: opts.campaignName,
    rules_dir: RULES_DIR,
    party: opts.partyRoster?.length ? formatPartyRoster(opts.partyRoster).replace(/^## Party\n/, '') : 'No player characters yet.',
    state: opts.state,
  })
}

/** The DM's own text (wrapped in a template only when one is chosen), plus a line naming an attached upload. */
export function buildUserMessage(opts: {
  templateId?: string
  userInput: string
  campaignName: string
  fileContext?: { id: string; filename: string; path: string; type: FileCategory }
  /** entities the DM @-mentioned, so Quill can read_entity them without searching */
  mentions?: Array<{ entityType: string; entitySlug: string; name: string }>
  /** preloaded <quill-context> block for mentioned or active entities */
  entityContext?: string
}): string {
  let prompt = opts.templateId && opts.templateId !== 'freeform'
    ? populateTemplate(loadTemplate(opts.templateId, PROMPTS_DIR).body, { campaign_name: opts.campaignName, user_input: opts.userInput })
    : opts.userInput
  if (opts.mentions?.length) {
    prompt += `\n\n[Mentioned: ${opts.mentions.map(m => `${m.name} (${m.entityType} ${m.entitySlug})`).join('; ')}]`
  }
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
  if (opts.entityContext) {
    prompt += `\n\n${opts.entityContext}`
  }
  return prompt
}
