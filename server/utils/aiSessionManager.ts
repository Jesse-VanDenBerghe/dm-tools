import { spawnCli, sendMessage, terminateCli, type CliSession, type SseEvent } from './cliManager'
import { loadTemplate, populateTemplate } from './promptTemplates'
import { join } from 'path'

interface ActiveSession {
  cliSession: CliSession
  conversationId: number
  listeners: Array<(event: SseEvent) => void>
}

const activeSessions = new Map<string, ActiveSession>()

const PROMPTS_DIR = join(process.cwd(), 'server', 'prompts')

export function getActiveSession(campaignSlug: string): ActiveSession | undefined {
  return activeSessions.get(campaignSlug)
}

export function startSession(opts: {
  campaignSlug: string
  conversationId: number
  resumeSessionId?: string
}): ActiveSession {
  const existing = activeSessions.get(opts.campaignSlug)
  if (existing) {
    terminateCli(existing.cliSession)
    activeSessions.delete(opts.campaignSlug)
  }

  const listeners: Array<(event: SseEvent) => void> = []

  const cliSession = spawnCli({
    resume: opts.resumeSessionId,
    onEvent: (event) => {
      for (const listener of listeners) {
        listener(event)
      }
    },
  })

  const active: ActiveSession = {
    cliSession,
    conversationId: opts.conversationId,
    listeners,
  }

  activeSessions.set(opts.campaignSlug, active)
  return active
}

export function buildPrompt(opts: {
  templateId?: string
  userInput: string
  campaignName: string
}): string {
  const tplId = opts.templateId || 'freeform'
  const tpl = loadTemplate(tplId, PROMPTS_DIR)
  return populateTemplate(tpl.body, {
    campaign_name: opts.campaignName,
    user_input: opts.userInput,
  })
}

export { sendMessage, terminateCli }
