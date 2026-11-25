import type { Campaign } from '~/server/utils/appDb'
import { tableEvents } from '~/server/utils/tableEvents'

export default defineEventHandler((event) => {
  const { slug } = event.context.campaign as Campaign
  const res = event.node.res
  setHeader(event, 'Content-Type', 'text/event-stream')
  setHeader(event, 'Cache-Control', 'no-cache')
  setHeader(event, 'Connection', 'keep-alive')

  const ping = () => res.write('data: changed\n\n')
  tableEvents.on(slug, ping)
  event.node.req.on('close', () => tableEvents.off(slug, ping))
  ping() // initial state on connect
  event._handled = true
})
