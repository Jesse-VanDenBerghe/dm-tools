import { readFile } from 'fs/promises'
import { existsSync, readdirSync } from 'fs'
import { join } from 'path'
import { homedir } from 'os'
import type { BeatChangePayload } from '../../utils/beatChange'

export interface HistoryMessage {
  role: 'user' | 'assistant' | 'tool' | 'proposal' | 'beat_change'
  content: string
  tool?: string
  args?: Record<string, unknown>
  proposalId?: number
  beatChange?: BeatChangePayload
  timestamp?: string
}

const PROJECTS = join(homedir(), '.claude', 'projects')

/** Where the CLI keeps transcripts for sessions run in `cwd` (it replaces every non-alphanumeric character with '-'). */
export function projectDir(cwd: string): string {
  return join(PROJECTS, cwd.replace(/[^a-zA-Z0-9]/g, '-'))
}

/** A session's transcript, wherever the CLI put it (Quill's own folder, or the repo for older conversations). */
export function findCliTranscript(cliSessionId: string): string | null {
  if (!/^[\w-]+$/.test(cliSessionId) || !existsSync(PROJECTS)) return null
  const file = `${cliSessionId}.jsonl`
  for (const dir of readdirSync(PROJECTS)) {
    const path = join(PROJECTS, dir, file)
    if (existsSync(path)) return path
  }
  return null
}

const TEMPLATE_MARKERS = [
  'propose_entity_update tool.',
  'always use the propose_entity_update tool',
]

// Older prompts wrapped the DM's text: template, then the text, then the party roster, this note and any attachment line.
const APPENDED_NOTE = '\n\nIMPORTANT: When writing wikilinks'
const PARTY_ROSTER = /\n\n## Party\n(?:- [^\n]*(?:\n|$))*$/
// today the message is the DM's own text, plus lines naming @-mentioned entities, an attached upload, and preloaded context
const ATTACHMENT = /(?:\n\n\[(?:Attached (?:image|PDF|file)|Mentioned): [^\n]*\])+\s*$/
const QUILL_CONTEXT = /\n\n<quill-context>[\s\S]*?<\/quill-context>\s*/g

function extractUserMessage(promptText: string): string {
  const cleaned = promptText.replace(QUILL_CONTEXT, '')
  const legacy = cleaned.includes(APPENDED_NOTE) || TEMPLATE_MARKERS.some(m => cleaned.includes(m))
  if (!legacy) return cleaned.replace(ATTACHMENT, '').trim()
  let text = cleaned
  const appended = text.lastIndexOf(APPENDED_NOTE)
  if (appended >= 0) text = text.slice(0, appended)
  text = text.replace(PARTY_ROSTER, '')
  for (const marker of TEMPLATE_MARKERS) {
    const idx = text.indexOf(marker)
    if (idx >= 0) {
      const after = text.slice(idx + marker.length).trim()
      if (after) return after
    }
  }
  const lines = text.trim().split('\n')
  return lines[lines.length - 1]?.trim() || text
}

/** A prompt the CLI stored as a user entry (string or text blocks); null for tool results and CLI meta entries. */
function userPromptText(entry: Record<string, unknown>, msg: Record<string, unknown>): string | null {
  if (entry.isMeta) return null
  const content = msg.content
  const text = typeof content === 'string'
    ? content
    : Array.isArray(content) && content.every(b => b?.type === 'text' || b?.type === 'image')
      ? content.filter(b => b.type === 'text').map(b => String(b.text ?? '')).join('\n')
      : ''
  const trimmed = text.trimStart()
  return trimmed && !trimmed.startsWith('<task-notification>') && !trimmed.startsWith('<command-') ? text : null
}

// tools whose result names a proposal ("Proposal #12 …"), shown as a proposal card
const PROPOSAL_TOOLS = new Set(['mcp__dm-tools__propose_entity_update', 'mcp__dm-tools__propose_stat_block', 'mcp__dm-tools__propose_pc'])

function extractToolResultText(content: unknown): string {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  return content
    .map(part => {
      if (typeof part === 'string') return part
      if (part && typeof part === 'object' && 'text' in part) {
        return String((part as { text?: unknown }).text ?? '')
      }
      return ''
    })
    .join('\n')
}

export async function loadCliHistory(cliSessionId: string): Promise<HistoryMessage[]> {
  const filePath = findCliTranscript(cliSessionId)
  if (!filePath) return []

  const raw = await readFile(filePath, 'utf-8')
  const lines = raw.trim().split('\n').filter(Boolean)
  const messages: HistoryMessage[] = []
  const pendingProposalToolIds = new Set<string>()
  // older CLIs logged the prompt both as an enqueue and as a user entry; show it once
  let lastQueued: string | null = null

  for (const line of lines) {
    let entry: Record<string, unknown>
    try {
      entry = JSON.parse(line)
    } catch {
      continue
    }

    const type = entry.type as string

    if (type === 'queue-operation' && entry.operation === 'enqueue') {
      const content = entry.content as string
      // the CLI also queues its own notices (hook and background-task notes); they are not the DM's messages
      if (!content || content.trimStart().startsWith('<task-notification>')) continue
      lastQueued = extractUserMessage(content)
      messages.push({
        role: 'user',
        content: lastQueued,
        timestamp: entry.timestamp as string,
      })
      continue
    }

    if (type === 'assistant') {
      const msg = entry.message as Record<string, unknown> | undefined
      if (!msg) continue
      const contentBlocks = msg.content as Array<Record<string, unknown>> | undefined
      if (!Array.isArray(contentBlocks)) continue

      for (const block of contentBlocks) {
        if (block.type === 'text' && block.text) {
          messages.push({
            role: 'assistant',
            content: block.text as string,
            timestamp: entry.timestamp as string,
          })
        }
        if (block.type === 'tool_use') {
          const toolName = block.name as string
          const input = block.input as Record<string, unknown>
          if (PROPOSAL_TOOLS.has(toolName)) {
            pendingProposalToolIds.add(block.id as string)
            messages.push({
              role: 'tool',
              content: `Proposing changes to ${input.entityType ?? input.kind ?? 'pc'}/${input.slug}`,
              tool: toolName,
              args: input,
              timestamp: entry.timestamp as string,
            })
          } else if (toolName?.startsWith('mcp__dm-tools__')) {
            messages.push({
              role: 'tool',
              content: `Using ${toolName.replace('mcp__dm-tools__', '')}`,
              tool: toolName,
              args: input,
              timestamp: entry.timestamp as string,
            })
          }
        }
      }
    }

    if (type === 'user') {
      const msg = entry.message as Record<string, unknown> | undefined
      if (!msg) continue
      const prompt = userPromptText(entry, msg)
      if (prompt !== null) {
        const content = extractUserMessage(prompt)
        if (content !== lastQueued) messages.push({ role: 'user', content, timestamp: entry.timestamp as string })
        lastQueued = null
        continue
      }
      const contentBlocks = msg.content as Array<Record<string, unknown>> | undefined
      if (!Array.isArray(contentBlocks)) continue

      for (const block of contentBlocks) {
        if (block.type === 'tool_result' && pendingProposalToolIds.has(block.tool_use_id as string)) {
          pendingProposalToolIds.delete(block.tool_use_id as string)
          const text = extractToolResultText(block.content)
          const match = /Proposal #(\d+)/.exec(text)
          if (match) {
            messages.push({
              role: 'proposal',
              content: '',
              proposalId: Number(match[1]),
              timestamp: entry.timestamp as string,
            })
          }
        }
      }
    }
  }

  return messages
}
