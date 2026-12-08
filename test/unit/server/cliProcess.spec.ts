import { EventEmitter } from 'events'
import { PassThrough } from 'stream'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { children, spawnMock, writeFileMock, unlinkMock, existsMock } = vi.hoisted(() => {
  const children: FakeChild[] = []
  return {
    children,
    spawnMock: vi.fn(),
    writeFileMock: vi.fn(),
    unlinkMock: vi.fn(),
    existsMock: vi.fn(() => true),
  }
})
type FakeChild = EventEmitter & { stdout: PassThrough; stderr: PassThrough; stdin: PassThrough; kill: ReturnType<typeof vi.fn> }
vi.mock('child_process', () => ({ spawn: spawnMock }))
vi.mock('fs', async (orig) => ({
  ...(await orig<typeof import('fs')>()),
  mkdirSync: vi.fn(),
  writeFileSync: writeFileMock,
  unlinkSync: unlinkMock,
  existsSync: existsMock,
}))

import { agyQuillArgs, quillArgs, runCliMessage } from '~/server/utils/cliManager'
import { buildSystemPrompt, buildUserMessage, dispatchEvent, sendSessionMessage, startSession } from '~/server/utils/aiSessionManager'
import type { SseEvent } from '~/server/utils/cliManager'

function fakeChild(): FakeChild {
  const child = Object.assign(new EventEmitter(), { stdout: new PassThrough(), stderr: new PassThrough(), stdin: new PassThrough(), kill: vi.fn() })
  children.push(child)
  return child
}
const line = (c: FakeChild, msg: unknown) => c.stdout.write(`${JSON.stringify(msg)}\n`)
const tick = () => new Promise(r => setTimeout(r, 0))

describe('Quill CLI process', () => {
  beforeEach(() => {
    children.length = 0
    spawnMock.mockReset()
    spawnMock.mockImplementation(() => fakeChild())
    writeFileMock.mockReset()
    unlinkMock.mockReset()
    existsMock.mockReset()
    existsMock.mockReturnValue(true)
  })
  afterEach(() => vi.useRealTimers())

  it('starts the CLI locked down to the dm-tools tools', () => {
    const args = quillArgs({ resumeSessionId: 's1', systemPrompt: 'Be Quill' })
    expect(args).toEqual(expect.arrayContaining(['--strict-mcp-config', '--permission-mode', 'dontAsk', '--append-system-prompt', 'Be Quill', '--resume', 's1']))
    expect(args[args.indexOf('--tools') + 1]).toBe('Read')
    expect(args[args.indexOf('--setting-sources') + 1]).toBe('')
    expect(args).toContain('mcp__dm-tools')
    expect(args.filter(a => a.startsWith('Read(//'))).toHaveLength(2)
    expect(args).not.toContain('Bash')
  })

  it('reports the session id early, a failed result as an error, and stderr only as a log', async () => {
    const events: SseEvent[] = []
    const ids: string[] = []
    runCliMessage({ prompt: 'hi', onEvent: e => events.push(e), onSessionId: id => ids.push(id) })
    const c = children[0]!
    line(c, { type: 'system', subtype: 'init', session_id: 'abc' })
    c.stderr.write('warning: some hook said hello\n')
    line(c, { type: 'result', subtype: 'error_max_turns', is_error: true, session_id: 'abc' })
    await tick()
    c.emit('exit', 1, null)
    expect(ids).toEqual(['abc', 'abc'])
    expect(events).toEqual([{ type: 'error', message: 'Quill stopped (error_max_turns).' }, { type: 'done', sessionId: 'abc' }])
  })

  it('turns a missing binary or a crash into an error instead of an empty reply', async () => {
    const missing: SseEvent[] = []
    runCliMessage({ prompt: 'hi', onEvent: e => missing.push(e) })
    children[0]!.emit('error', Object.assign(new Error('spawn claude ENOENT'), { code: 'ENOENT' }))
    expect(missing).toEqual([{ type: 'error', message: 'The claude CLI is not installed or not on PATH.' }, { type: 'done' }])

    const crashed: SseEvent[] = []
    runCliMessage({ prompt: 'hi', onEvent: e => crashed.push(e) })
    children[1]!.stderr.write('fatal: out of tokens\n')
    await tick()
    children[1]!.emit('exit', 2, null)
    expect(crashed[0]).toEqual({ type: 'error', message: 'Quill stopped unexpectedly (exit code 2): fatal: out of tokens' })
  })

  it('stops a run that takes too long', () => {
    vi.useFakeTimers()
    const events: SseEvent[] = []
    runCliMessage({ prompt: 'hi', onEvent: e => events.push(e) })
    vi.advanceTimersByTime(10 * 60_000)
    expect(children[0]!.kill).toHaveBeenCalledWith('SIGTERM')
    expect(events.map(e => e.type)).toEqual(['error', 'done'])
  })

  it('ignores a replaced run so it cannot end or feed the new one', async () => {
    const session = startSession({ campaignSlug: 'c1', conversationId: 1 })
    const seen: SseEvent[] = []
    session.listeners.push(e => seen.push(e))
    const saved: string[] = []
    sendSessionMessage(session, 'first', { onSessionId: id => saved.push(id) })
    sendSessionMessage(session, 'second', { onSessionId: id => saved.push(id) })
    const [old, current] = children
    expect(old!.kill).toHaveBeenCalled()
    old!.emit('exit', null, 'SIGTERM')
    line(old!, { type: 'system', subtype: 'init', session_id: 'old' })
    line(current!, { type: 'system', subtype: 'init', session_id: 'new' })
    line(current!, { type: 'assistant', message: { content: [{ type: 'text', text: 'Hello' }] } })
    await tick()
    expect(saved).toEqual(['new'])
    expect(seen).toEqual([{ type: 'text', content: 'Hello' }])
    expect(session.activeProcess).toBe(current)
  })

  it('builds locked-down agy CLI args', () => {
    const args = agyQuillArgs({
      prompt: '-lead with dash',
      resumeSessionId: 'agy-1',
      model: 'gemini-4-carbon-low',
      addDirs: ['/uploads', '/rules'],
    })
    expect(args).toEqual([
      '--print=-lead with dash',
      '--output-format', 'stream-json',
      '--disable-slash-commands',
      '--dangerously-skip-permissions',
      '--add-dir', '/uploads',
      '--add-dir', '/rules',
      '--model', 'gemini-4-carbon-low',
      '--conversation', 'agy-1',
    ])
  })

  it('runs agy CLI with workspace plugin, AGENTS.md cleanup, PATH prepend, and streaming events', async () => {
    const events: SseEvent[] = []
    const ids: string[] = []
    runCliMessage({
      prompt: 'Make an NPC',
      provider: 'agy',
      model: 'gemini-4-carbon-low',
      systemPrompt: 'Be Quill',
      onEvent: e => events.push(e),
      onSessionId: id => ids.push(id),
    })

    expect(spawnMock).toHaveBeenCalledTimes(1)
    const [bin, args, spawnOpts] = spawnMock.mock.calls[0]!
    expect(bin).toBe('agy')
    expect(args).toEqual(expect.arrayContaining(['--print=Make an NPC', '--output-format', 'stream-json', '--disable-slash-commands', '--dangerously-skip-permissions', '--model', 'gemini-4-carbon-low']))
    expect(spawnOpts.env?.PATH).toContain('/.local/bin:')

    const writtenPaths = writeFileMock.mock.calls.map(c => String(c[0]))
    expect(writtenPaths.some(p => p.endsWith('.agents/plugins/dm-tools/plugin.json'))).toBe(true)
    expect(writtenPaths.some(p => p.endsWith('.agents/plugins/dm-tools/mcp_config.json'))).toBe(true)
    expect(writtenPaths.some(p => p.endsWith('.agents/plugins/dm-tools/rules/AGENTS.md'))).toBe(true)

    const c = children[0]!
    expect(c.stdin.writableEnded).toBe(true)
    line(c, { event: 'init', conversation_id: 'agy-123', init: {} })
    line(c, { event: 'step_update', step_update: { step_type: 'tool', state: 'ACTIVE', tool_name: 'call_mcp_tool', tool_info: { parameters: { ServerName: 'dm-tools', ToolName: 'list_entities', Arguments: { entityType: 'npc' } } } } })
    line(c, { event: 'step_update', step_update: { step_type: 'agent_response', state: 'ACTIVE', text_delta: 'Here is ' } })
    line(c, { event: 'step_update', step_update: { step_type: 'agent_response', state: 'DONE', text_delta: 'Kael.' } })
    line(c, { event: 'result', result: { conversation_id: 'agy-123', status: 'SUCCESS', response: 'Here is Kael.' } })
    await tick()
    c.emit('exit', 0, null)

    expect(ids).toEqual(['agy-123', 'agy-123'])
    expect(events).toEqual([
      { type: 'tool_call', tool: 'list_entities', args: { entityType: 'npc' } },
      { type: 'text', content: 'Here is ' },
      { type: 'text', content: 'Kael.' },
      { type: 'done', sessionId: 'agy-123' },
    ])
  })

  it('unlinks AGENTS.md when no systemPrompt, falls back to result.response, and handles errors/ANSI stripping', async () => {
    const fallbackEvents: SseEvent[] = []
    runCliMessage({ prompt: 'hi', provider: 'agy', onEvent: e => fallbackEvents.push(e) })
    expect(unlinkMock.mock.calls.some(c => String(c[0]).endsWith('.agents/plugins/dm-tools/rules/AGENTS.md'))).toBe(true)
    line(children[0]!, { event: 'init', conversation_id: 'agy-fb', init: {} })
    line(children[0]!, { event: 'result', result: { conversation_id: 'agy-fb', status: 'SUCCESS', response: 'Only final response' } })
    await tick()
    children[0]!.emit('exit', 0, null)
    expect(fallbackEvents).toEqual([
      { type: 'text', content: 'Only final response' },
      { type: 'done', sessionId: 'agy-fb' },
    ])

    const errored: SseEvent[] = []
    runCliMessage({ prompt: 'hi', provider: 'agy', onEvent: e => errored.push(e) })
    line(children[1]!, { event: 'result', result: { conversation_id: '', status: 'ERROR', error: 'Invalid model' } })
    await tick()
    children[1]!.emit('exit', 1, null)
    expect(errored).toEqual([
      { type: 'error', message: 'Invalid model' },
      { type: 'done' },
    ])

    const ansiCrashed: SseEvent[] = []
    runCliMessage({ prompt: 'hi', provider: 'agy', onEvent: e => ansiCrashed.push(e) })
    children[2]!.stderr.write('\u001b[31mAuth failed\u001b[0m\n')
    await tick()
    children[2]!.emit('exit', 1, null)
    expect(ansiCrashed).toEqual([
      { type: 'error', message: 'Quill stopped unexpectedly (exit code 1): Auth failed' },
      { type: 'done' },
    ])

    const missing: SseEvent[] = []
    runCliMessage({ prompt: 'hi', provider: 'agy', onEvent: e => missing.push(e) })
    children[3]!.emit('error', Object.assign(new Error('spawn agy ENOENT'), { code: 'ENOENT' }))
    expect(missing).toEqual([
      { type: 'error', message: 'The agy CLI is not installed or not on PATH.' },
      { type: 'done' },
    ])
  })

  it('routes dispatched proposal events through sendSessionMessage onEvent and listeners once', () => {
    const session = startSession({ campaignSlug: 'c-prop', conversationId: 11, provider: 'agy' })
    const listenerEvents: SseEvent[] = []
    const persistedEvents: SseEvent[] = []
    session.listeners.push(e => listenerEvents.push(e))
    sendSessionMessage(session, 'Update npc', { onEvent: e => persistedEvents.push(e) })

    dispatchEvent(session, { type: 'proposal', proposalId: 32 })

    expect(listenerEvents).toEqual([{ type: 'proposal', proposalId: 32 }])
    expect(persistedEvents).toEqual([{ type: 'proposal', proposalId: 32 }])
  })
})

describe('Quill prompts', () => {
  it('puts the standing instructions and fresh state in the system prompt, and the DM text alone in the message', () => {
    const system = buildSystemPrompt({ campaignName: 'Norse', partyRoster: [{ name: 'Barnacle', class: 'Rogue' }], state: 'Running: session "19"' })
    expect(system).toContain('campaign is "Norse"')
    expect(system).toContain('Daggerheart')
    expect(system).toContain('- Barnacle, Rogue')
    expect(system).toContain('Running: session "19"')
    expect(system).not.toContain('{{')
    expect(buildUserMessage({ userInput: 'Make a wolf', campaignName: 'Norse' })).toBe('Make a wolf')
    expect(buildUserMessage({ userInput: 'Read this', campaignName: 'Norse', fileContext: { id: 'u1', filename: 'a.pdf', path: '/x/a.pdf', type: 'pdf' } }))
      .toBe('Read this\n\n[Attached PDF: "a.pdf" at /x/a.pdf (upload ID: u1). Read this file to answer the user\'s question.]')
    expect(buildUserMessage({ userInput: 'What does @Thorbjörg want?', campaignName: 'Norse', mentions: [{ entityType: 'npc', entitySlug: 'thorbjorg', name: 'Thorbjörg' }] }))
      .toBe('What does @Thorbjörg want?\n\n[Mentioned: Thorbjörg (npc thorbjorg)]')
    expect(buildUserMessage({
      userInput: 'Flesh out @Pink',
      campaignName: 'Norse',
      entityContext: '<quill-context>\n### [Mentioned] Pink (npc/pink)\n</quill-context>',
    })).toBe('Flesh out @Pink\n\n<quill-context>\n### [Mentioned] Pink (npc/pink)\n</quill-context>')
  })
})
