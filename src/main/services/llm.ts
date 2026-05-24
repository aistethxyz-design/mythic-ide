import { getApiKey, getSettings } from './settings'

export interface LlmJsonResult<T> {
  data: T | null
  source: 'llm' | 'none'
}

/**
 * Shared OpenAI chat completion helper for all narrative agents.
 */
export async function callOpenAiJson<T>(
  system: string,
  userPayload: unknown
): Promise<LlmJsonResult<T>> {
  const settings = await getSettings()
  if (settings.aiProvider !== 'openai') return { data: null, source: 'none' }
  const key = await getApiKey('openai')
  if (!key) return { data: null, source: 'none' }

  try {
    const r = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`
      },
      body: JSON.stringify({
        model: settings.aiModel || 'gpt-4o-mini',
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: JSON.stringify(userPayload) }
        ],
        temperature: 0.2
      })
    })
    if (!r.ok) {
      console.error('[llm] call failed', r.status, await r.text())
      return { data: null, source: 'none' }
    }
    const body = (await r.json()) as {
      choices?: Array<{ message?: { content?: string } }>
    }
    const content = body.choices?.[0]?.message?.content
    if (!content) return { data: null, source: 'none' }
    return { data: JSON.parse(content) as T, source: 'llm' }
  } catch (e) {
    console.error('[llm] error', e)
    return { data: null, source: 'none' }
  }
}
