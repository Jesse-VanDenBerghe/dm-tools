import { parseCropBody } from '~/server/utils/tableTokens'

export default defineEventHandler(async (event) => {
  const { db } = event.context
  const body = parseCropBody(await readBody(event))
  if (!body.ok) throw createError({ statusCode: 400, statusMessage: 'Invalid crop body' })
  if (!db.getTableImage(body.ownerType, body.ownerRef)) throw createError({ statusCode: 404, statusMessage: 'No image to crop' })
  db.setTableImageCrop(body.ownerType, body.ownerRef, body.crop)
  return { crop: body.crop }
})
