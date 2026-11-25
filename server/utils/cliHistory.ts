import { readFile } from 'fs/promises'
import { existsSync } from 'fs'
import { join } from 'path'
import { homedir } from 'os'

export interface HistoryMessage {
  role: 'user' | 'assistant' | 'tool' | 'proposal'
  content: string
  tool?: string
  args?: Record<string, unknown>
  proposalId?: number
  timestamp?: string
}

function getSessionFilePath(cliSessionId: string): string {
  const cwd = process.cwd()
  const projectKey = cwd.replace(/\//g, '-')
  return join(homedir(), '.claude', 'projects', projectKey, `${cliSessionId}.jsonl`)
}

const TEMPLATE_MARKERS = [
  'propose_entity_update tool.',
  'always use the propose_entity_update tool',
]

function extractUserMessage(promptText: string): string {
  for (const marker of TEMPLATE_MARKERS) {
    const idx = promptText.indexOf(marker)
    if (idx >= 0) {
      const after = promptText.slice(idx + marker.length).trim()
      if (after) return after
    }
  }
  const lines = promptText.split('\n')
  return lines[lines.length - 1]?.trim() || promptText
}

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
  const filePath = getSessionFilePath(cliSessionId)
  if (!existsSync(filePath)) return []

  const raw = await readFile(filePath, 'utf-8')
  const lines = raw.trim().split('\n').filter(Boolean)
  const messages: HistoryMessage[] = []
  const pendingProposalToolIds = new Set<string>()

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
      if (!content) continue
      messages.push({
        role: 'user',
        content: extractUserMessage(content),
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
          if (toolName === 'mcp__dm-tools__propose_entity_update') {
            pendingProposalToolIds.add(block.id as string)
            messages.push({
              role: 'tool',
              content: `Proposing changes to ${input.entityType}/${input.slug}`,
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
