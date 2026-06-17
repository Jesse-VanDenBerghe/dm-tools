import { spawn, type ChildProcess } from 'child_process'
import { join } from 'path'
import { createInterface } from 'readline'

export interface SseEvent {
  type: 'text' | 'tool_call' | 'proposal' | 'done' | 'error'
  content?: string
  tool?: string
  args?: Record<string, unknown>
  proposalId?: number
  sessionId?: string
  message?: string
}

export function parseSdkMessage(msg: Record<string, unknown>): SseEvent {
  if (msg.type === 'result') {
    return { type: 'done', sessionId: msg.session_id as string }
  }

  if (msg.type === 'assistant') {
    const message = msg.message as Record<string, unknown>
    const content = message.content as Array<Record<string, unknown>>
    if (!content || content.length === 0) return { type: 'text', content: '' }

    const block = content[0]
    if (block.type === 'text') {
      return { type: 'text', content: block.text as string }
    }
    if (block.type === 'tool_use') {
      return { type: 'tool_call', tool: block.name as string, args: block.input as Record<string, unknown> }
    }
  }

  return { type: 'text', content: '' }
}

export interface CliSession {
  process: ChildProcess
  sessionId: string | null
  onEvent: (event: SseEvent) => void
}

const MCP_CONFIG_PATH = join(process.cwd(), 'mcp', 'config.json')

export function spawnCli(opts: {
  resume?: string
  onEvent: (event: SseEvent) => void
}): CliSession {
  const args = ['--sdk', '--output-format', 'json', '--mcp-config', MCP_CONFIG_PATH]
  if (opts.resume) {
    args.push('--resume', opts.resume)
  }

  const child = spawn('claude', args, {
    stdio: ['pipe', 'pipe', 'pipe'],
    cwd: process.cwd(),
  })

  const session: CliSession = {
    process: child,
    sessionId: null,
    onEvent: opts.onEvent,
  }

  const rl = createInterface({ input: child.stdout! })
  rl.on('line', (line) => {
    if (!line.trim()) return
    try {
      const msg = JSON.parse(line)
      const event = parseSdkMessage(msg)
      if (event.type === 'done' && event.sessionId) {
        session.sessionId = event.sessionId
      }
      session.onEvent(event)
    } catch {
      // ignore non-JSON lines
    }
  })

  child.stderr?.on('data', (data) => {
    const text = data.toString().trim()
    if (text) {
      session.onEvent({ type: 'error', message: text })
    }
  })

  child.on('exit', () => {
    session.onEvent({ type: 'done' })
  })

  return session
}

export function sendMessage(session: CliSession, message: string): void {
  const payload = JSON.stringify({ type: 'user', message }) + '\n'
  session.process.stdin?.write(payload)
}

export function terminateCli(session: CliSession): void {
  session.process.kill('SIGTERM')
}
