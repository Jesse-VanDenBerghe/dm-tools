import type { Campaign } from '~/server/utils/appDb'
import { getActiveSession, addSessionListener } from '~/server/utils/aiSessionManager'
import type { SseEvent } from '~/server/utils/cliManager'

export default defineEventHandler(async (event) => {
  const campaign = event.context.campaign as Campaign

  setHeader(event, 'Content-Type', 'text/event-stream')
  setHeader(event, 'Cache-Control', 'no-cache')
  setHeader(event, 'Connection', 'keep-alive')

  const active = getActiveSession(campaign.slug)

  const send = (sseEvent: SseEvent) => {
    const data = JSON.stringify(sseEvent)
    event.node.res.write(`data: ${data}\n\n`)
  }

  if (!active) {
    send({ type: 'error', message: 'No active session' })
    event.node.res.end()
    return
  }

  const listener = (sseEvent: SseEvent) => {
    send(sseEvent)

    // the CLI session id is saved by chat.post as soon as the run starts
    if (sseEvent.type === 'done') cleanup()
  }

  addSessionListener(active, listener)

  const cleanup = () => {
    const idx = active.listeners.indexOf(listener)
    if (idx !== -1) active.listeners.splice(idx, 1)
    event.node.res.end()
  }

  event.node.req.on('close', cleanup)

  // Keep connection open -- Nitro will handle it
  event._handled = true
})
