/**
 * 插件层共用的 HTTP 边角料。
 *
 * 只包所有联网插件都要做的两件事：
 *   1. 把一次失败响应的响应体读成一句人话（各工具的报错文案自己拼）
 *   2. 把「调用方取消」和「本次请求超时」合并成一个 signal
 *
 * 重试、缓存、限流不在这里——那些是装配层的策略，不是 HTTP 的语义。
 */

/** 读失败响应体，读不出来给占位，最多 300 字。 */
export async function failureText(response: Response): Promise<string> {
  const raw = await response.text().catch(() => '')
  const flat = raw.replace(/\s+/g, ' ').trim()
  if (flat === '') return '（响应体为空）'
  return flat.length <= 300 ? flat : `${flat.slice(0, 300)}…`
}

/**
 * 调用方的取消信号 + 本次请求的超时，谁先到就断谁。
 *
 * AbortSignal.any 在 Node 20+ 可用；外面传 undefined 时退化成纯超时。
 */
export function withTimeout(signal: AbortSignal | undefined, timeoutMs: number): AbortSignal {
  const timeout = AbortSignal.timeout(timeoutMs)
  if (signal === undefined) return timeout
  return AbortSignal.any([signal, timeout])
}

/** 判断这次失败是不是「被我们自己的超时掐掉的」（不依赖 instanceof，DOMException 未必继承 Error）。 */
export function isTimeout(signal: AbortSignal): boolean {
  if (!signal.aborted) return false
  const reason = signal.reason as { name?: unknown } | undefined
  return typeof reason?.name === 'string' && reason.name === 'TimeoutError'
}
