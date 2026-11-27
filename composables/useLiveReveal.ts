import type { ArtReveal, ArtRevealCtl } from '~/composables/useArtReveal'

/** One shared copy of what is on the table, so the run page, the slide-over and the detail pages always agree. */
export const sharedReveal = () => useState<ArtReveal | null>('artReveal', () => null)

/**
 * The art reveal of whichever session is running, for pages outside the run page (entity detail pages, the slide-over).
 * `live` is false when no session is running, which hides the Show art buttons.
 */
export function useLiveReveal(): ArtRevealCtl & { live: Ref<boolean>; sync: () => Promise<void> } {
  const api = useApi()
  const sessionId = ref<number | null>(null)
  const ctl = useArtReveal(sessionId, undefined, sharedReveal())
  async function sync() {
    try { sessionId.value = (await api.get<{ id: number } | null>('/api/sessions/running'))?.id ?? null }
    catch { sessionId.value = null }
    await ctl.refresh()
  }
  return { ...ctl, live: computed(() => sessionId.value !== null), sync }
}
