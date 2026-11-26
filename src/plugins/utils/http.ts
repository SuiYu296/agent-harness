/**
 * 插件层共用的 HTTP 边角料。
 *
 * 只包所有联网插件都要做的三件事：
 *   1. 把一次失败响应的响应体读成一句人话（各工具的报错文案自己拼）
 *   2. 把「调用方取消」和「本次请求超时」合并成一个 signal
 *   3. 发一次请求，把超时 / 被取消 / 连不上分成三类抛出来（文案由调用方给）
 *
 * 重试、缓存、限流不在这里——那些是装配层的策略，不是 HTTP 的语义。
 * 状态码怎么解释也不在这里：401 对搜索是 key 不对、对抓取是被站点拒绝，
 * 同一个数字在不同工具里含义不同，硬统一只会把文案写错。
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

/**
 * 三种失败各自怎么说。
 *
 * 每个工具的受众不同：搜索可以建议「换个短一点的查询」，抓取得报出是哪个地址
 * 超时。所以这里只收文案，不收判断。
 */
export interface RequestMessages {
  /** 超时：参数是这次用的毫秒数 */
  timeout(ms: number): string
  /** 被调用方取消（用户按 Esc、上游 signal 断了）；不给就用通用文案 */
  canceled?(): string
  /** 连不上（DNS、TLS、连接被重置）；不给就把原错误原样抛出去 */
  network?(error: unknown): string
}

/**
 * 发一次请求。
 *
 * 只做一件事：把「超时」「被取消」「连不上」分清楚再抛。非 2xx 不在这里判——
 * 原样把 Response 交给调用方，因为每个工具对状态码的解释不一样。
 */
export async function sendRequest(
  input: string | URL,
  init: RequestInit,
  options: { timeoutMs: number; signal?: AbortSignal; messages: RequestMessages },
): Promise<Response> {
  const combined = withTimeout(options.signal, options.timeoutMs)
  try {
    return await fetch(input, { ...init, signal: combined })
  } catch (error) {
    if (isTimeout(combined)) throw new Error(options.messages.timeout(options.timeoutMs))
    if (combined.aborted) throw new Error(options.messages.canceled?.() ?? '请求被取消')
    if (options.messages.network !== undefined) throw new Error(options.messages.network(error))
    throw error
  }
}
