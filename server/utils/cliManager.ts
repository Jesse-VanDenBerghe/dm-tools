import { spawn, type ChildProcess } from 'child_process'
import { existsSync, mkdirSync, unlinkSync, writeFileSync } from 'fs'
import { homedir } from 'os'
import { dirname, join, resolve } from 'path'
import { createInterface } from 'readline'
import { findCliTranscript, projectDir } from './cliHistory'
import type { BeatChangePayload } from '../../utils/beatChange'

export type AiProvider = 'claude' | 'agy'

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
  type: 'text' | 'tool_call' | 'proposal' | 'beat_change' | 'done' | 'error'
  content?: string
  tool?: string
  args?: Record<string, unknown>
  proposalId?: number
  beatChange?: BeatChangePayload
  sessionId?: string
  message?: string
}

function stripAnsi(text: string): string {
  return text.replace(/\u001b\[[0-9;]*m/g, '')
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

/** Parse a single NDJSON event emitted by `agy --print=... --output-format stream-json`. */
export function parseAgyStreamMessage(msg: Record<string, unknown>): SseEvent | null {
  if (msg.event === 'init') {
    return null
  }

  if (msg.event === 'step_update') {
    const su = msg.step_update as Record<string, unknown> | undefined
    if (!su) return null

    if (su.step_type === 'agent_response' && typeof su.text_delta === 'string' && su.text_delta.length > 0) {
      return { type: 'text', content: su.text_delta }
    }

    if (su.step_type === 'tool' && su.tool_name === 'call_mcp_tool' && su.state === 'ACTIVE') {
      const toolInfo = su.tool_info as Record<string, unknown> | undefined
      const params = toolInfo?.parameters as {
        ServerName?: string
        ToolName?: string
        Arguments?: Record<string, unknown>
      } | undefined

      if (typeof params?.ToolName === 'string') {
        return { type: 'tool_call', tool: params.ToolName, args: params.Arguments }
      }
    }

    return null
  }

  if (msg.event === 'result') {
    const res = msg.result as Record<string, unknown> | undefined
    const conversationId = typeof res?.conversation_id === 'string' && res.conversation_id ? res.conversation_id : undefined
    return { type: 'done', sessionId: conversationId }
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

function dmToolsMcpServer() {
  return {
    command: 'npx',
    args: ['tsx', join(REPO, 'mcp', 'server.ts')],
    env: { NUXT_BASE_URL: process.env.NUXT_BASE_URL || 'http://localhost:3000' },
  }
}

// absolute paths so the server runs from any cwd
const MCP_CONFIG = JSON.stringify({
  mcpServers: {
    'dm-tools': dmToolsMcpServer(),
  },
})

/**
 * Quill runs locked down: only the dm-tools MCP server, Read limited to uploads and the rules library,
 * no user/project settings (hooks, plugins, other MCP servers), and nothing that asks for permission.
 */
export function quillArgs(opts: { resumeSessionId?: string; systemPrompt?: string; model?: string }): string[] {
  const args = [
    '-p', '--output-format', 'stream-json', '--verbose',
    '--mcp-config', MCP_CONFIG, '--strict-mcp-config',
    '--setting-sources', '',
    '--tools', 'Read',
    '--allowedTools', 'mcp__dm-tools', `Read(/${UPLOAD_DIR}/**)`, `Read(/${RULES_DIR}/**)`,
    '--permission-mode', 'dontAsk',
    '--model', opts.model || QUILL_MODEL,
  ]
  if (opts.systemPrompt) args.push('--append-system-prompt', opts.systemPrompt)
  if (opts.resumeSessionId) args.push('--resume', opts.resumeSessionId)
  return args
}

/** Build CLI arguments for running Quill via Antigravity CLI (`agy`) in headless stream-json mode. */
export function agyQuillArgs(opts: {
  prompt: string
  resumeSessionId?: string
  model?: string
  addDirs?: string[]
}): string[] {
  const args = [
    `--print=${opts.prompt}`,
    '--output-format', 'stream-json',
    '--disable-slash-commands',
    '--dangerously-skip-permissions',
  ]
  for (const dir of opts.addDirs ?? []) {
    args.push('--add-dir', dir)
  }
  if (opts.model) args.push('--model', opts.model)
  if (opts.resumeSessionId) args.push('--conversation', opts.resumeSessionId)
  return args
}

/** Prepare the `agy` workspace plugin with the `dm-tools` MCP server and optional system prompt rule. */
export function prepareAgyWorkspace(systemPrompt?: string): void {
  const pluginDir = join(QUILL_CWD, '.agents', 'plugins', 'dm-tools')
  const rulesDir = join(pluginDir, 'rules')
  mkdirSync(rulesDir, { recursive: true })
  mkdirSync(UPLOAD_DIR, { recursive: true })

  writeFileSync(join(pluginDir, 'plugin.json'), JSON.stringify({ name: 'dm-tools' }), 'utf-8')
  writeFileSync(
    join(pluginDir, 'mcp_config.json'),
    JSON.stringify({ mcpServers: { 'dm-tools': dmToolsMcpServer() } }, null, 2),
    'utf-8',
  )

  const rulesPath = join(rulesDir, 'AGENTS.md')
  if (systemPrompt) {
    writeFileSync(rulesPath, systemPrompt, 'utf-8')
  } else {
    try { unlinkSync(rulesPath) } catch { /* ignore */ }
  }
}

// Conversations started before Quill had its own folder live in the repo's project; resume them from there.
function cwdFor(resumeSessionId?: string): string {
  const transcript = resumeSessionId ? findCliTranscript(resumeSessionId) : null
  return transcript && dirname(transcript) === projectDir(REPO) ? REPO : QUILL_CWD
}

export function runCliMessage(opts: {
  prompt: string
  provider?: AiProvider
  model?: string
  resumeSessionId?: string
  systemPrompt?: string
  /** the CLI session id, as soon as the run starts (and again when it ends) */
  onSessionId?: (id: string) => void
  onEvent: (event: SseEvent) => void
}): ChildProcess {
  const provider: AiProvider = opts.provider ?? 'claude'
  let binary = 'claude'
  let args: string[]
  let cwd: string
  let env: NodeJS.ProcessEnv | undefined

  if (provider === 'agy') {
    binary = 'agy'
    cwd = QUILL_CWD
    prepareAgyWorkspace(opts.systemPrompt)
    const addDirs = [UPLOAD_DIR, ...(existsSync(RULES_DIR) ? [RULES_DIR] : [])]
    args = agyQuillArgs({
      prompt: opts.prompt,
      resumeSessionId: opts.resumeSessionId,
      model: opts.model,
      addDirs,
    })
    env = {
      ...process.env,
      PATH: `${join(homedir(), '.local', 'bin')}:${process.env.PATH || ''}`,
    }
  } else {
    cwd = cwdFor(opts.resumeSessionId)
    mkdirSync(cwd, { recursive: true })
    args = quillArgs({
      resumeSessionId: opts.resumeSessionId,
      systemPrompt: opts.systemPrompt,
      model: opts.model,
    })
  }

  const child = spawn(binary, args, { stdio: ['pipe', 'pipe', 'pipe'], cwd, ...(env ? { env } : {}) })

  let finished = false
  let sawResult = false
  let sawTextDelta = false
  let lastSessionId: string | undefined
  let stderr = ''
  const emit = (event: SseEvent) => {
    if (finished) return
    if (event.type === 'text') sawTextDelta = true
    if (event.type === 'done') { finished = true; clearTimeout(timer) }
    opts.onEvent(event)
  }
  const fail = (message: string) => { emit({ type: 'error', message }); emit({ type: 'done' }) }
  const timer = setTimeout(() => {
    child.kill('SIGTERM')
    fail(`Quill took longer than ${Math.round(TIMEOUT_MS / 60_000)} minutes and was stopped.`)
  }, TIMEOUT_MS)

  child.on('error', (error) => {
    const missingMsg = provider === 'agy'
      ? 'The agy CLI is not installed or not on PATH.'
      : 'The claude CLI is not installed or not on PATH.'
    fail((error as NodeJS.ErrnoException).code === 'ENOENT' ? missingMsg : `Quill could not start: ${error.message}`)
  })
  child.stdin?.on('error', () => { /* the child exited before reading the prompt; exit reports it */ })
  if (provider !== 'agy') {
    child.stdin?.write(opts.prompt)
  }
  child.stdin?.end()

  const rl = createInterface({ input: child.stdout! })
  rl.on('line', (line) => {
    if (!line.trim()) return
    let msg: Record<string, unknown>
    try { msg = JSON.parse(line) } catch { return }

    if (provider === 'agy') {
      if (msg.event === 'init' && typeof msg.conversation_id === 'string' && msg.conversation_id) {
        lastSessionId = msg.conversation_id
        opts.onSessionId?.(msg.conversation_id)
      }
      if (msg.event === 'result') {
        sawResult = true
        const res = msg.result as Record<string, unknown> | undefined
        if (typeof res?.conversation_id === 'string' && res.conversation_id) {
          lastSessionId = res.conversation_id
          opts.onSessionId?.(res.conversation_id)
        }
        if (res?.status && res.status !== 'SUCCESS') {
          const errMsg = typeof res.error === 'string' && res.error ? res.error : `Quill stopped (${String(res.status)}).`
          emit({ type: 'error', message: errMsg })
        } else if (!sawTextDelta && res?.status === 'SUCCESS' && typeof res.response === 'string' && res.response.trim()) {
          emit({ type: 'text', content: res.response })
        }
      }
      const event = parseAgyStreamMessage(msg)
      if (event) {
        if (event.type === 'done' && !event.sessionId && lastSessionId) {
          emit({ ...event, sessionId: lastSessionId })
        } else {
          emit(event)
        }
      }
      return
    }

    if (typeof msg.session_id === 'string' && (msg.type === 'system' || msg.type === 'result')) {
      lastSessionId = msg.session_id
      opts.onSessionId?.(msg.session_id)
    }
    if (msg.type === 'result') {
      sawResult = true
      if (msg.is_error || (msg.subtype && msg.subtype !== 'success')) {
        emit({ type: 'error', message: typeof msg.result === 'string' && msg.result ? msg.result : `Quill stopped (${String(msg.subtype ?? 'error')}).` })
      }
    }
    const event = parseStreamMessage(msg)
    if (event) {
      if (event.type === 'done' && !event.sessionId && lastSessionId) {
        emit({ ...event, sessionId: lastSessionId })
      } else {
        emit(event)
      }
    }
  })

  // stderr carries warnings and hook noise too; it is only an error when the run itself fails
  child.stderr?.on('data', (data) => { stderr = (stderr + data.toString()).slice(-4000) })

  child.on('exit', (code, signal) => {
    const cleanStderr = stripAnsi(stderr).trim()
    if (!sawResult && code !== 0 && signal !== 'SIGTERM') {
      emit({ type: 'error', message: `Quill stopped unexpectedly${code !== null ? ` (exit code ${code})` : ''}${cleanStderr ? `: ${cleanStderr.split('\n').at(-1)}` : ''}` })
    }
    if (cleanStderr) console.warn('[quill]', cleanStderr.slice(-1000))
    emit({ type: 'done' })
  })

  return child
}

export function terminateCliProcess(child: ChildProcess): void {
  child.kill('SIGTERM')
}
