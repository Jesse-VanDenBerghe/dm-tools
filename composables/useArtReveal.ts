import type { RevealOwner } from '~/utils/revealOwner'

export interface ArtReveal { url: string; label: string; ownerType: string; ownerRef: string }
export interface ArtRevealCtl {
  reveal: Ref<ArtReveal | null>
  show: (owner: RevealOwner) => Promise<void>
  hide: () => Promise<void>
}

/** The session's current TV art reveal: loaded from the table state, refreshed after show/hide. */
export function useArtReveal(sessionId: number, onError: (message: string) => void = () => {}) {
  const api = useApi()
  const reveal = ref<ArtReveal | null>(null)
  async function refresh() {
    try { reveal.value = (await api.get<{ reveal: ArtReveal | null }>(`/api/table/${sessionId}/state`)).reveal }
    catch (cause) { onError(cause instanceof Error ? cause.message : 'Could not load the shown art.') }
  }
  async function act(call: () => Promise<unknown>, fallback: string) {
    try { await call() } catch (cause) { onError(cause instanceof Error ? cause.message : fallback) }
    await refresh()
  }
  const show = (owner: RevealOwner) => act(() => api.post(`/api/table/${sessionId}/reveal`, owner), 'Could not show the art.')
  const hide = () => act(() => api.del(`/api/table/${sessionId}/reveal`), 'Could not hide the art.')
  return { reveal, refresh, show, hide }
}
