import { spawn, type ChildProcess } from 'child_process'
import { mkdirSync } from 'fs'
import { homedir } from 'os'
import { dirname, join, resolve } from 'path'
import { createInterface } from 'readline'
import { findCliTranscript, projectDir } from './cliHistory'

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

const REPO = process.cwd()
const DATA_DIR = resolve(REPO, process.env.DATA_DIR || 'data')
/** Quill's own working folder: no CLAUDE.md, no project settings, its transcripts kept apart from dev sessions. */
export const QUILL_CWD = join(DATA_DIR, 'quill')
export const QUILL_MODEL = process.env.QUILL_MODEL || 'sonnet'
const TIMEOUT_MS = Number(process.env.QUILL_TIMEOUT_MS) || 10 * 60_000
const UPLOAD_DIR = join(DATA_DIR, 'tmp', 'uploads')
const RULES_DIR = process.env.DAGGERHEART_LIBRARY || join(homedir(), 'Documents', 'Daggerheart_Library')

// absolute paths so the server runs from any cwd
const MCP_CONFIG = JSON.stringify({
  mcpServers: {
    'dm-tools': {
      command: 'npx',
      args: ['tsx', join(REPO, 'mcp', 'server.ts')],
      env: { NUXT_BASE_URL: process.env.NUXT_BASE_URL || 'http://localhost:3000' },
    },
  },
})

/**
 * Quill runs locked down: only the dm-tools MCP server, Read limited to uploads and the rules library,
 * no user/project settings (hooks, plugins, other MCP servers), and nothing that asks for permission.
 */
export function quillArgs(opts: { resumeSessionId?: string; systemPrompt?: string }): string[] {
  const args = [
    '-p', '--output-format', 'stream-json', '--verbose',
    '--mcp-config', MCP_CONFIG, '--strict-mcp-config',
    '--setting-sources', '',
    '--tools', 'Read',
    '--allowedTools', 'mcp__dm-tools', `Read(/${UPLOAD_DIR}/**)`, `Read(/${RULES_DIR}/**)`,
    '--permission-mode', 'dontAsk',
    '--model', QUILL_MODEL,
  ]
  if (opts.systemPrompt) args.push('--append-system-prompt', opts.systemPrompt)
  if (opts.resumeSessionId) args.push('--resume', opts.resumeSessionId)
  return args
}

// Conversations started before Quill had its own folder live in the repo's project; resume them from there.
function cwdFor(resumeSessionId?: string): string {
  const transcript = resumeSessionId ? findCliTranscript(resumeSessionId) : null
  return transcript && dirname(transcript) === projectDir(REPO) ? REPO : QUILL_CWD
}

export function runCliMessage(opts: {
  prompt: string
  resumeSessionId?: string
  systemPrompt?: string
  /** the CLI session id, as soon as the run starts (and again when it ends) */
  onSessionId?: (id: string) => void
  onEvent: (event: SseEvent) => void
}): ChildProcess {
  const cwd = cwdFor(opts.resumeSessionId)
  mkdirSync(cwd, { recursive: true })
  const child = spawn('claude', quillArgs(opts), { stdio: ['pipe', 'pipe', 'pipe'], cwd })

  let finished = false
  let sawResult = false
  let stderr = ''
  const emit = (event: SseEvent) => {
    if (finished) return
    if (event.type === 'done') { finished = true; clearTimeout(timer) }
    opts.onEvent(event)
  }
  const fail = (message: string) => { emit({ type: 'error', message }); emit({ type: 'done' }) }
  const timer = setTimeout(() => {
    child.kill('SIGTERM')
    fail(`Quill took longer than ${Math.round(TIMEOUT_MS / 60_000)} minutes and was stopped.`)
  }, TIMEOUT_MS)

  child.on('error', (error) => {
    fail((error as NodeJS.ErrnoException).code === 'ENOENT' ? 'The claude CLI is not installed or not on PATH.' : `Quill could not start: ${error.message}`)
  })
  child.stdin?.on('error', () => { /* the child exited before reading the prompt; exit reports it */ })
  child.stdin?.write(opts.prompt)
  child.stdin?.end()

  const rl = createInterface({ input: child.stdout! })
  rl.on('line', (line) => {
    if (!line.trim()) return
    let msg: Record<string, unknown>
    try { msg = JSON.parse(line) } catch { return }
    if (typeof msg.session_id === 'string' && (msg.type === 'system' || msg.type === 'result')) opts.onSessionId?.(msg.session_id)
    if (msg.type === 'result') {
      sawResult = true
      if (msg.is_error || (msg.subtype && msg.subtype !== 'success')) {
        emit({ type: 'error', message: typeof msg.result === 'string' && msg.result ? msg.result : `Quill stopped (${String(msg.subtype ?? 'error')}).` })
      }
    }
    const event = parseStreamMessage(msg)
    if (event) emit(event)
  })

  // stderr carries warnings and hook noise too; it is only an error when the run itself fails
  child.stderr?.on('data', (data) => { stderr = (stderr + data.toString()).slice(-4000) })

  child.on('exit', (code, signal) => {
    if (!sawResult && code !== 0 && signal !== 'SIGTERM') {
      emit({ type: 'error', message: `Quill stopped unexpectedly${code !== null ? ` (exit code ${code})` : ''}${stderr.trim() ? `: ${stderr.trim().split('\n').at(-1)}` : ''}` })
    }
    if (stderr.trim()) console.warn('[quill]', stderr.trim().slice(-1000))
    emit({ type: 'done' })
  })

  return child
}

export function terminateCliProcess(child: ChildProcess): void {
  child.kill('SIGTERM')
}
