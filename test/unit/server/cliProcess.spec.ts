import { EventEmitter } from 'events'
import { PassThrough } from 'stream'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { children, spawnMock } = vi.hoisted(() => {
  const children: FakeChild[] = []
  return { children, spawnMock: vi.fn() }
})
type FakeChild = EventEmitter & { stdout: PassThrough; stderr: PassThrough; stdin: PassThrough; kill: ReturnType<typeof vi.fn> }
vi.mock('child_process', () => ({ spawn: spawnMock }))
vi.mock('fs', async (orig) => ({ ...(await orig<typeof import('fs')>()), mkdirSync: vi.fn() }))

import { quillArgs, runCliMessage } from '~/server/utils/cliManager'
import { buildSystemPrompt, buildUserMessage, sendSessionMessage, startSession } from '~/server/utils/aiSessionManager'
import type { SseEvent } from '~/server/utils/cliManager'

function fakeChild(): FakeChild {
  const child = Object.assign(new EventEmitter(), { stdout: new PassThrough(), stderr: new PassThrough(), stdin: new PassThrough(), kill: vi.fn() })
  children.push(child)
  return child
}
const line = (c: FakeChild, msg: unknown) => c.stdout.write(`${JSON.stringify(msg)}\n`)
const tick = () => new Promise(r => setTimeout(r, 0))

describe('Quill CLI process', () => {
  beforeEach(() => { children.length = 0; spawnMock.mockReset(); spawnMock.mockImplementation(() => fakeChild()) })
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
  })
})
