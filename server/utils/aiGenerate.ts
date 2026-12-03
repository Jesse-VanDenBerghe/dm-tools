import { runCliMessage, type AiProvider } from '~/server/utils/cliManager'
import { getConfiguredAiModel, getConfiguredAiProvider } from '~/server/utils/aiSettings'

export function runOneShot(prompt: string, opts?: { provider?: AiProvider; model?: string }): Promise<string> {
  const provider = opts?.provider ?? getConfiguredAiProvider()
  const model = opts?.model ?? getConfiguredAiModel(provider)
  return new Promise((resolve, reject) => {
    let text = ''
    runCliMessage({
      prompt,
      provider,
      model,
      onEvent: (event) => {
        if (event.type === 'text' && event.content) {
          text += event.content
        }
        if (event.type === 'done') {
          resolve(text)
        }
        if (event.type === 'error' && event.message) {
          reject(new Error(event.message))
        }
      },
    })
  })
}

export function extractJson(text: string): unknown {
  // Try to parse the whole text first
  try {
    return JSON.parse(text.trim())
  } catch {
    // Look for a JSON block (```json ... ``` or bare { ... })
    const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/)
    if (fenced) {
      try {
        return JSON.parse(fenced[1]!.trim())
      } catch {
        // fall through
      }
    }
    // Find the outermost { } block
    const start = text.indexOf('{')
    const end = text.lastIndexOf('}')
    if (start !== -1 && end !== -1 && end > start) {
      try {
        return JSON.parse(text.slice(start, end + 1))
      } catch {
        // fall through
      }
    }
    throw new Error('No valid JSON found in AI response')
  }
}
