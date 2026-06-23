import type { SessionRecap, TimelineEvent } from '~/server/utils/db'

export function useRecapSummary(sessionId: number) {
  const api = useApi()
  const playerRecap = ref('')
  const stateSnapshot = ref('')
  const isGenerating = ref(false)

  async function load() {
    const recap = await api.get<SessionRecap>(`/api/sessions/${sessionId}/recap`)
    playerRecap.value = recap.playerRecap ?? ''
    stateSnapshot.value = recap.stateSnapshot ?? ''
  }

  async function save() {
    await api.put(`/api/sessions/${sessionId}/recap`, {
      playerRecap: playerRecap.value,
      stateSnapshot: stateSnapshot.value,
    })
  }

  async function generateAll(events: TimelineEvent[]) {
    isGenerating.value = true
    try {
      const activeEvents = events.filter(e => !e.deleted)
      const timelineText = activeEvents.map(e => `- ${e.editedContent ?? e.content}`).join('\n')
      const result = await api.post<{ playerRecap: string; stateSnapshot: string }>(
        `/api/sessions/${sessionId}/recap/generate`,
        { timeline: timelineText }
      )
      playerRecap.value = result.playerRecap
      stateSnapshot.value = result.stateSnapshot
      await save()
    } finally {
      isGenerating.value = false
    }
  }

  async function refineSection(section: 'playerRecap' | 'stateSnapshot', instruction: string, events: TimelineEvent[]) {
    isGenerating.value = true
    try {
      const activeEvents = events.filter(e => !e.deleted)
      const timelineText = activeEvents.map(e => `- ${e.editedContent ?? e.content}`).join('\n')
      const currentText = section === 'playerRecap' ? playerRecap.value : stateSnapshot.value
      const result = await api.post<{ text: string }>(
        `/api/sessions/${sessionId}/recap/refine`,
        { section, currentText, instruction, timeline: timelineText }
      )
      if (section === 'playerRecap') playerRecap.value = result.text
      else stateSnapshot.value = result.text
      await save()
    } finally {
      isGenerating.value = false
    }
  }

  return { playerRecap, stateSnapshot, isGenerating, load, save, generateAll, refineSection }
}
