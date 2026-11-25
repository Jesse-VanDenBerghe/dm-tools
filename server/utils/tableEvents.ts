import { EventEmitter } from 'events'

// Pings per campaign slug whenever its DB is mutated; the player view refetches on each ping.
export const tableEvents = new EventEmitter().setMaxListeners(0)
