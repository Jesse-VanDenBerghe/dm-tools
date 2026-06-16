import { join } from 'path'
import { createAppDatabase } from './appDb'

const dbPath = process.env.APP_DB_PATH || join(process.cwd(), 'app.db')

export const appDb = createAppDatabase(dbPath)
