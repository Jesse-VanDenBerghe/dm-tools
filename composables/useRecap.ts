import type { SessionRecap } from '~/server/utils/db'

const STEPS = ['timeline', 'followups', 'summary', 'threads', 'world'] as const
type RecapStep = (typeof STEPS)[number]

export function useRecap(sessionId: number) {
  const api = useApi()
  const step = ref<RecapStep>('timeline')

  async function loadRecap() {
    const recap = await api.get<SessionRecap>(`/api/sessions/${sessionId}/recap`)
    if (recap.currentStep && STEPS.includes(recap.currentStep as RecapStep)) {
      step.value = recap.currentStep as RecapStep
    }
  }

  function goToStep(target: RecapStep) {
    step.value = target
    api.put(`/api/sessions/${sessionId}/recap`, { currentStep: target })
  }

  return { step, steps: STEPS, goToStep, loadRecap }
}
