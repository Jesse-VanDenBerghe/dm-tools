import { describe, it, expect } from 'vitest'
import { resolveTableImage, resolveSessionCover } from '~/server/utils/tableImage'

const mk = (rows: Record<string, string>) => (t: string, r: string) => rows[`${t}:${r}`] ?? null
const base = { combatActive: false, sceneSlug: 'tavern' as string | null, sessionId: 7 }
const all = { 'scene_combat:tavern': 'sc.png', 'scene:tavern': 's.png', 'session:7': 'se.png', 'campaign:default': 'c.png' }

describe('resolveTableImage', () => {
  it('combat active + scene combat image wins', () => {
    expect(resolveTableImage({ ...base, combatActive: true, lookup: mk(all) })).toBe('sc.png')
  })
  it('combat active, no combat image -> scene image', () => {
    expect(resolveTableImage({ ...base, combatActive: true, lookup: mk({ ...all, 'scene_combat:tavern': undefined as any }) })).toBe('s.png')
  })
  it('combat inactive ignores combat image', () => {
    expect(resolveTableImage({ ...base, lookup: mk(all) })).toBe('s.png')
  })
  it('no scene image -> session image', () => {
    expect(resolveTableImage({ ...base, lookup: mk({ 'session:7': 'se.png', 'campaign:default': 'c.png' }) })).toBe('se.png')
  })
  it('no scene active skips scene steps', () => {
    expect(resolveTableImage({ ...base, sceneSlug: null, combatActive: true, lookup: mk(all) })).toBe('se.png')
  })
  it('falls back to campaign default', () => {
    expect(resolveTableImage({ ...base, lookup: mk({ 'campaign:default': 'c.png' }) })).toBe('c.png')
  })
  it('null when nothing set', () => {
    expect(resolveTableImage({ ...base, lookup: mk({}) })).toBeNull()
  })
})

describe('resolveSessionCover', () => {
  const opts = { sessionId: 7, sceneSlugs: ['road', 'tavern'] }
  it('session image wins', () => {
    expect(resolveSessionCover({ ...opts, lookup: mk(all) })).toBe('se.png')
  })
  it('first flow scene that has an image', () => {
    expect(resolveSessionCover({ ...opts, lookup: mk({ 'scene:tavern': 's.png', 'campaign:default': 'c.png' }) })).toBe('s.png')
  })
  it('campaign default, then null', () => {
    expect(resolveSessionCover({ ...opts, lookup: mk({ 'campaign:default': 'c.png' }) })).toBe('c.png')
    expect(resolveSessionCover({ ...opts, lookup: mk({}) })).toBeNull()
  })
})

import { tokenOwnerType } from "~/server/utils/tableImages"
describe("tokenOwnerType", () => {
  it("accepts only the three token owner types", () => {
    expect(tokenOwnerType("pc_token")).toBe("pc_token")
    expect(tokenOwnerType("adversary_token")).toBe("adversary_token")
    expect(tokenOwnerType("npc_token")).toBe("npc_token")
    for (const t of ["location", "faction", "item", "lore", "environment"]) expect(tokenOwnerType(`${t}_token`)).toBe(`${t}_token`)
    for (const v of ["scene", "", undefined, ["pc_token"]]) expect(tokenOwnerType(v)).toBeNull()
  })
})
