import type { SessionRecap } from '~/server/utils/db'

// 'scenes' is optional: finishing does not require it (see finish.post.ts)
const STEPS = ['timeline', 'followups', 'summary', 'threads', 'scenes', 'world'] as const
type RecapStep = (typeof STEPS)[number]

export function useRecap(sessionId: number) {
  const api = useApi()
  const step = ref<RecapStep>('timeline')
  const completedSteps = ref<RecapStep[]>([])

  async function loadRecap() {
    const recap = await api.get<SessionRecap>(`/api/sessions/${sessionId}/recap`)
    if (recap.currentStep && STEPS.includes(recap.currentStep as RecapStep)) {
      step.value = recap.currentStep as RecapStep
    }
    completedSteps.value = recap.completedSteps.filter((value): value is RecapStep => STEPS.includes(value as RecapStep))
  }

  function goToStep(target: RecapStep) {
    step.value = target
    api.put(`/api/sessions/${sessionId}/recap`, { currentStep: target })
  }

  async function completeStep(target: RecapStep) {
    if (!completedSteps.value.includes(target)) completedSteps.value = [...completedSteps.value, target]
    await api.put(`/api/sessions/${sessionId}/recap`, { completedSteps: completedSteps.value })
  }

  return { step, steps: STEPS, completedSteps, goToStep, completeStep, loadRecap }
}
