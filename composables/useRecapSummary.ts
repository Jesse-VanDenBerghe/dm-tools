import type { SessionRecap, Session } from '~/server/utils/db'

export function useRecapSummary(sessionId: number) {
  const api = useApi()
  const playerRecap = ref('')
  const stateSnapshot = ref('')
  const title = ref('')
  const isGenerating = ref(false)
  const isSuggestingTitle = ref(false)

  async function load() {
    const [recap, session] = await Promise.all([
      api.get<SessionRecap>(`/api/sessions/${sessionId}/recap`),
      api.get<Session>(`/api/sessions/${sessionId}`),
    ])
    playerRecap.value = recap.playerRecap ?? ''
    stateSnapshot.value = recap.stateSnapshot ?? ''
    title.value = session.title ?? ''
  }

  async function save() {
    await api.put(`/api/sessions/${sessionId}/recap`, {
      playerRecap: playerRecap.value,
      stateSnapshot: stateSnapshot.value,
    })
  }

  async function saveTitle() {
    await api.put(`/api/sessions/${sessionId}`, { title: title.value || null })
  }

  async function suggestTitle() {
    isSuggestingTitle.value = true
    try {
      const result = await api.post<{ title: string }>(
        `/api/sessions/${sessionId}/recap/suggest-title`,
        {}
      )
      title.value = result.title
      await saveTitle()
    } finally {
      isSuggestingTitle.value = false
    }
  }

  async function generateAll() {
    isGenerating.value = true
    try {
      const result = await api.post<{ playerRecap: string; stateSnapshot: string }>(
        `/api/sessions/${sessionId}/recap/generate`,
        {}
      )
      playerRecap.value = result.playerRecap
      stateSnapshot.value = result.stateSnapshot
      await save()
    } finally {
      isGenerating.value = false
    }
  }

  async function refineSection(section: 'playerRecap' | 'stateSnapshot', instruction: string) {
    isGenerating.value = true
    try {
      const currentText = section === 'playerRecap' ? playerRecap.value : stateSnapshot.value
      const result = await api.post<{ text: string }>(
        `/api/sessions/${sessionId}/recap/refine`,
        { section, currentText, instruction }
      )
      if (section === 'playerRecap') playerRecap.value = result.text
      else stateSnapshot.value = result.text
      await save()
    } finally {
      isGenerating.value = false
    }
  }

  return {
    playerRecap, stateSnapshot, title,
    isGenerating, isSuggestingTitle,
    load, save, saveTitle, suggestTitle, generateAll, refineSection,
  }
}
