import prompts from './ollamaPrompts.json'
import contract from './ollamaContract.json'

export type AiTask = 'small' | 'turtle' | 'dream'

const schema = contract.format

export function aiInterpretationEndpoint(
  mode = import.meta.env.MODE,
  dev = import.meta.env.DEV,
  configuredBase: string | undefined = import.meta.env.VITE_AI_BASE_URL,
) {
  if (mode === 'private') return contract.path
  const base = configuredBase?.trim().replace(/\/$/, '')
  return base ? `${base}/api/chat` : dev ? contract.path : undefined
}

export function validateAiInterpretation(value: unknown, task?: AiTask): string[] {
  if (!value || typeof value !== 'object' || Object.keys(value).length !== 1 || !('paragraphs' in value)
    || !Array.isArray(value.paragraphs) || value.paragraphs.length < 1 || value.paragraphs.length > 2
    || value.paragraphs.some((p) => typeof p !== 'string' || !p.trim() || p.length > 300
      || /[\r\n|#*`]|\p{Extended_Pictographic}|[？?]|^\s*(?:[-•]|\d+[.、])\s*/u.test(p))
    || value.paragraphs.join('').length > 450
    || (task === 'dream' && (value.paragraphs.length !== 1 || /欢迎.{0,8}补充|你可以.{0,8}补充|字数[：:]|核对过程[：:]/u.test(value.paragraphs[0])))) throw new Error('AI 返回格式不符合要求，请重试。')
  return value.paragraphs.map((p: string) => p.trim())
}

export async function requestAiInterpretation(task: AiTask, context: string, signal: AbortSignal) {
  const endpoint = aiInterpretationEndpoint()
  if (!endpoint) throw new Error('当前未连接 AI 服务')
  const response = await fetch(endpoint, {
    method: 'POST', signal, headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: contract.model, stream: false, think: false, format: task === 'dream' ? { ...schema, properties: { paragraphs: { ...schema.properties.paragraphs, maxItems: 1 } } } : schema,
      messages: [
        { role: 'system', content: [prompts.common, prompts[task]].join('\n\n') },
        { role: 'user', content: context },
      ],
    }),
  })
  if (!response.ok) throw new Error('暂时无法连接 AI，请检查本机模型服务后重试。')
  try {
    const payload: unknown = await response.json()
    const content = (payload as { message?: { content?: unknown } })?.message?.content
    return validateAiInterpretation(typeof content === 'string' ? JSON.parse(content) : undefined, task)
  } catch {
    throw new Error('AI 返回格式不符合要求，请重试。')
  }
}
