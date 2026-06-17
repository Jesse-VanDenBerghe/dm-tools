import { spawn, type ChildProcess } from 'child_process'
import { join } from 'path'
import { createInterface } from 'readline'

export interface ImageData {
  data: string
  mediaType: string
}

type ContentBlock =
  | { type: 'text'; text: string }
  | { type: 'image'; source: { type: 'base64'; media_type: string; data: string } }

export function buildContentBlocks(prompt: string, images: ImageData[]): ContentBlock[] {
  const blocks: ContentBlock[] = images.map(img => ({
    type: 'image',
    source: { type: 'base64', media_type: img.mediaType, data: img.data },
  }))
  blocks.push({ type: 'text', text: prompt })
  return blocks
}

export interface SseEvent {
  type: 'text' | 'tool_call' | 'proposal' | 'done' | 'error'
  content?: string
  tool?: string
  args?: Record<string, unknown>
  proposalId?: number
  sessionId?: string
  message?: string
}

export function parseStreamMessage(msg: Record<string, unknown>): SseEvent | null {
  if (msg.type === 'system') {
    return null
  }

  if (msg.type === 'result') {
    return { type: 'done', sessionId: msg.session_id as string }
  }

  if (msg.type === 'assistant') {
    let content: Array<Record<string, unknown>> | undefined
    if (Array.isArray(msg.content)) {
      content = msg.content as Array<Record<string, unknown>>
    } else if (msg.message && typeof msg.message === 'object') {
      const message = msg.message as Record<string, unknown>
      if (Array.isArray(message.content)) {
        content = message.content as Array<Record<string, unknown>>
      }
    }

    if (!content || content.length === 0) return null

    for (const block of content) {
      if (block.type === 'text') {
        return { type: 'text', content: block.text as string }
      }
      if (block.type === 'tool_use') {
        return { type: 'tool_call', tool: block.name as string, args: block.input as Record<string, unknown> }
      }
    }
  }

  if (msg.type === 'content_block_delta') {
    const delta = msg.delta as Record<string, unknown> | undefined
    if (delta?.type === 'text_delta') {
      return { type: 'text', content: delta.text as string }
    }
  }

  return null
}

const MCP_CONFIG_PATH = join(process.cwd(), 'mcp', 'config.json')

export function runCliMessage(opts: {
  prompt: string
  images?: ImageData[]
  resumeSessionId?: string
  onEvent: (event: SseEvent) => void
}): ChildProcess {
  const args = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--mcp-config', MCP_CONFIG_PATH]
  if (opts.resumeSessionId) {
    args.push('--resume', opts.resumeSessionId)
  }

  const child = spawn('claude', args, {
    stdio: ['pipe', 'pipe', 'pipe'],
    cwd: process.cwd(),
  })

  const content = buildContentBlocks(opts.prompt, opts.images || [])
  const message = JSON.stringify({ message: { role: 'user', content } })
  child.stdin?.write(message + '\n')
  child.stdin?.end()

  let doneEmitted = false

  const emit = (event: SseEvent) => {
    if (event.type === 'done') {
      if (doneEmitted) return
      doneEmitted = true
    }
    opts.onEvent(event)
  }

  const rl = createInterface({ input: child.stdout! })
  rl.on('line', (line) => {
    if (!line.trim()) return
    try {
      const msg = JSON.parse(line)
      const event = parseStreamMessage(msg)
      if (event) emit(event)
    } catch {
      // ignore non-JSON lines
    }
  })

  child.stderr?.on('data', (data) => {
    const text = data.toString().trim()
    if (text) {
      emit({ type: 'error', message: text })
    }
  })

  child.on('exit', () => {
    emit({ type: 'done' })
  })

  return child
}

export function terminateCliProcess(child: ChildProcess): void {
  child.kill('SIGTERM')
}
