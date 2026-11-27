import { createError } from 'h3'
import type { EncounterEntityType, SessionReferenceInput } from '~/types/daggerheart'
import type { Database } from './db'
import type { VaultService } from './vault'
import { readEncounterTemplate, validateEncounterCount, validateSceneAttachments } from './encounterValidation'

export async function snapshot(vault: VaultService, type: EncounterEntityType, slug: string, sceneSlug?: string, source: 'adversary' | 'npc' = 'adversary'): Promise<SessionReferenceInput> {
  const entity = await readEncounterTemplate(vault, source === 'npc' ? 'npc' : type, slug)
  const data = entity.data
  return {
    referenceType: type,
    label: data.name as string,
    details: source === 'npc' ? '' : entity.body, // NPC body is story prose, not features
    statBlock: { ...data, slug: entity.slug },
    sourceEntitySlug: entity.slug,
    sourceType: source,
    sourceSceneSlug: sceneSlug ?? null,
    maxHp: type === 'adversary' ? data.maxHp as number : 0,
    maxStress: type === 'adversary' ? data.maxStress as number : 0,
    armorSlots: 0,
    evasion: data.difficulty as number,
    thresholdMajor: type === 'adversary' ? data.thresholdMajor as number : 0,
    thresholdSevere: type === 'adversary' ? data.thresholdSevere as number : 0,
  }
}

function requireSession(db: Database, sessionId: number): void {
  if (!db.getSession(sessionId)) throw createError({ statusCode: 404, statusMessage: 'Session not found' })
}

export async function pullEncounterReference(db: Database, vault: VaultService, sessionId: number, type: EncounterEntityType, slug: string, count = 1, source: 'adversary' | 'npc' = 'adversary') {
  requireSession(db, sessionId)
  validateEncounterCount(count)
  if (type === 'environment' && count !== 1) {
    throw createError({ statusCode: 400, statusMessage: 'Environment count must be 1' })
  }
  const input = await snapshot(vault, type, slug, undefined, type === 'adversary' ? source : 'adversary')
  return db.importSessionReferences(sessionId, Array.from({ length: count }, () => input))
}

export async function pullSceneReferences(db: Database, vault: VaultService, sessionId: number, sceneSlug: string) {
  requireSession(db, sessionId)
  const inputs = await readSceneEncounterInputs(vault, sceneSlug)
  return db.importSessionReferences(sessionId, inputs, sceneSlug)
}

export async function readSceneEncounterInputs(vault: VaultService, sceneSlug: string): Promise<SessionReferenceInput[]> {
  let scene
  try {
    scene = await vault.readEntity('scene', sceneSlug)
  } catch {
    throw createError({ statusCode: 404, statusMessage: 'Scene not found' })
  }
  await validateSceneAttachments(vault, scene.data)
  const inputs: SessionReferenceInput[] = []
  for (const attachment of (scene.data.adversaries ?? []) as Array<{ slug: string; count: number; type?: 'npc' }>) {
    const input = await snapshot(vault, 'adversary', attachment.slug, sceneSlug, attachment.type)
    inputs.push(...Array.from({ length: attachment.count }, () => input))
  }
  for (const slug of new Set((scene.data.environments ?? []) as string[])) {
    inputs.push(await snapshot(vault, 'environment', slug, sceneSlug))
  }
  return inputs
}
