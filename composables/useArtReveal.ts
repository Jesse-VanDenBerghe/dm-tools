import { toValue, type MaybeRefOrGetter } from 'vue'
import type { RevealOwner } from '~/utils/revealOwner'

export interface ArtReveal { url: string; label: string; ownerType: string; ownerRef: string }
export interface ArtRevealCtl {
  reveal: Ref<ArtReveal | null>
  /** false when there is no live session to show art on; absent means always available */
  live?: Ref<boolean>
  show: (owner: RevealOwner) => Promise<void>
  hide: () => Promise<void>
}

/** The session's current TV art reveal: loaded from the table state, refreshed after show/hide. */
export function useArtReveal(sessionRef: MaybeRefOrGetter<number | null>, onError: (message: string) => void = () => {}, reveal: Ref<ArtReveal | null> = ref<ArtReveal | null>(null)) {
  const api = useApi()
  async function refresh() {
    const sessionId = toValue(sessionRef)
    if (sessionId === null) { reveal.value = null; return }
    try { reveal.value = (await api.get<{ reveal: ArtReveal | null }>(`/api/table/${sessionId}/state`)).reveal }
    catch (cause) { onError(cause instanceof Error ? cause.message : 'Could not load the shown art.') }
  }
  async function act(call: (sessionId: number) => Promise<unknown>, fallback: string) {
    const sessionId = toValue(sessionRef)
    if (sessionId === null) return
    try { await call(sessionId) } catch (cause) { onError(cause instanceof Error ? cause.message : fallback) }
    await refresh()
  }
  const show = (owner: RevealOwner) => act(id => api.post(`/api/table/${id}/reveal`, owner), 'Could not show the art.')
  const hide = () => act(id => api.del(`/api/table/${id}/reveal`), 'Could not hide the art.')
  return { reveal, refresh, show, hide }
}
