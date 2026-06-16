import { join } from 'path'
import { createDatabase } from './db'

const dbPath = join(process.cwd(), 'dm-tools.db')

export const db = createDatabase(dbPath)
