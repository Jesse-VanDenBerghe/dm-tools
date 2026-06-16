import { join } from 'path'
import { VaultService } from './vault'

const vaultPath = join(process.cwd(), 'campaign-vault')

export const vault = new VaultService(vaultPath)
