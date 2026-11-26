/**
 * provider 侧的失败翻译：HTTP 状态 + 响应体 → core 认识的 LlmError。
 *
 * 单独成文件的原因很实际：这段判断是「照着各家报错格式试出来的」，
 * 每次接新厂商都要回来补一条，混在 adapter 里改一次就得重读 400 行。
 */
import { LlmError } from '../../../core/llm/index.ts'

/** 按状态码和错误类型挑一个 core 认的机器码。 */
export function pickCode(status: number, kind: string, message: string): string {
  const lower = `${kind} ${message}`.toLowerCase()
  if (status === 401 || status === 403 || /auth|permission|unauthor/.test(lower)) return 'AUTH'
  if (status === 404 || /not_?found|does not exist|invalid model|no such model/.test(lower)) {
    return 'MODEL_NOT_FOUND'
  }
  if (status === 429 || /rate|quota|too many/.test(lower)) return 'RATE_LIMIT'
  if (status >= 500) return 'PROVIDER_5XX'
  return 'PROVIDER_HTTP'
}

/**
 * 从响应体里挖出 message 和错误类型。
 *
 * 三种形态都要认：裸 JSON、Anthropic 的 {error:{...}}、以及带 `event:error`
 * 前缀的 SSE 文本（百炼在非流式失败时就是这种，直接 parse 会失败）。
 */
export function readFailure(raw: string): { message: string; kind: string } {
  const whole = raw.trim()
  const NL = String.fromCharCode(10)
  const candidates: string[] = [whole]
  for (const line of whole.split(NL)) {
    const at = line.trim()
    if (at.startsWith('data:')) candidates.push(at.slice(5).trim())
  }

  for (const text of candidates) {
    if (!text.startsWith('{')) continue
    try {
      const parsed = JSON.parse(text) as {
        error?: { message?: unknown; type?: unknown; code?: unknown }
        message?: unknown
        code?: unknown
      }
      const inner = parsed.error
      let message = ''
      if (typeof inner?.message === 'string') message = inner.message
      else if (typeof parsed.message === 'string') message = parsed.message

      let kind = ''
      if (typeof inner?.type === 'string') kind = inner.type
      else if (typeof inner?.code === 'string') kind = inner.code
      else if (typeof parsed.code === 'string') kind = parsed.code

      if (message !== '' || kind !== '') return { message, kind }
    } catch {
      continue
    }
  }
  return { message: whole, kind: '' }
}

/**
 * HTTP 失败转成 LlmError。
 *
 * LlmError 的第二个参数是 code（字符串），不是 options——传错会在运行时
 * 抛 "code must be a non-empty string"，把真正的报错吃掉。
 */
export function httpFailure(provider: string, status: number, raw: string): LlmError {
  const { message, kind } = readFailure(raw)
  const code = pickCode(status, kind, message)

  let hint = ''
  if (code === 'MODEL_NOT_FOUND') hint = '（模型名可能不存在，用 /model 看一下当前值）'
  else if (code === 'AUTH') hint = '（key 与端点可能不配套）'
  else if (code === 'RATE_LIMIT') hint = '（超出频率限制，稍后再试）'

  const text = message === '' ? '（响应体为空）' : message.slice(0, 300)
  return new LlmError(`provider ${provider} 返回 ${status}${hint}：${text}`, code, { status })
}
