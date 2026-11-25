import type { Session } from './db'

export interface NextSessionEntities {
  sessionId: number
  label: string
  scenes: string[]
  adversaries: string[]
  environments: string[]
  npcs: string[]
}

type SceneLike = { slug: string; data: Record<string, unknown>; body?: string }

/** The next session = the first ready one, else the first in prep (queue order), else the running one. Played sessions never count. */
export function pickNextSession(sessions: Session[]): Session | null {
  for (const phase of ['ready', 'prep', 'run'] as const) {
    const found = sessions.find(s => s.phase === phase)
    if (found) return found
  }
  return null
}

export function sessionLabel(s: Session): string {
  return s.title || (s.sessionNumber ? `Session ${s.sessionNumber}` : s.vaultSessionSlug)
}

// Same pattern the client's useWikilinks uses: [[name]] or [[name|label]].
export function wikilinkNames(text: string): string[] {
  return [...text.matchAll(/\[\[([^\]|]+?)(?:\|[^\]]+)?\]\]/g)].map(m => m[1]!)
}

/**
 * Entities a session's scenes bring: attached adversaries (no `type`) and environments from the frontmatter,
 * NPCs attached with `type: npc` plus NPCs the scene links (body and frontmatter wikilinks, resolved by name).
 */
export async function collectSceneEntities(
  scenes: SceneLike[],
  resolveNpc: (name: string) => Promise<string | null>,
): Promise<Pick<NextSessionEntities, 'adversaries' | 'environments' | 'npcs'>> {
  const adversaries = new Set<string>()
  const environments = new Set<string>()
  const npcs = new Set<string>()
  for (const scene of scenes) {
    for (const a of (scene.data.adversaries ?? []) as Array<{ slug: string; type?: string }>) {
      (a.type === 'npc' ? npcs : adversaries).add(a.slug)
    }
    for (const slug of (scene.data.environments ?? []) as string[]) environments.add(slug)
    const text = [scene.body ?? '', ...Object.values(scene.data).map(v => String(v ?? ''))].join('\n')
    for (const name of new Set(wikilinkNames(text))) {
      const slug = await resolveNpc(name)
      if (slug) npcs.add(slug)
    }
  }
  return { adversaries: [...adversaries], environments: [...environments], npcs: [...npcs] }
}

/** A session's scenes: the flow's scene blocks first (in flow order), then attached scenes not already there. */
export function sessionSceneSlugs(
  flowBlocks: Array<{ blockType: string; sceneSlug?: string | null; sortOrder: number }>,
  attached: Array<{ sceneSlug: string }>,
): string[] {
  const fromFlow = flowBlocks
    .filter(b => b.blockType === 'scene' && b.sceneSlug)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map(b => b.sceneSlug!)
  return [...new Set([...fromFlow, ...attached.map(a => a.sceneSlug)])]
}
