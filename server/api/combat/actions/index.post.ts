import { createEncounterAction } from '~/server/utils/encounterActions'

export default defineEventHandler(async event => {
  return createEncounterAction(event.context.db, await readBody(event))
})
