/**
 * 插件层共用的 HTTP 边角料。
 *
 * 只包所有联网插件都要做的四件事：
 *   1. 把一次失败响应的响应体读成一句人话（各工具的报错文案自己拼）
 *   2. 把「调用方取消」和「本次请求超时」合并成一个 signal
 *   3. 发一次请求，把超时 / 被取消 / 连不上分成三类抛出来（文案由调用方给）
 *   4. 在这层之上加退避重试（429/5xx/网络类），超时和取消不重试
 *
 * 缓存不在这里：它是按 URL/query 的业务决策，各插件自己管。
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

/** 带名字的错误：重试层靠 name 判断「这类失败该不该再试」，比匹配文案可靠。 */
function requestError(message: string, name: 'TimeoutError' | 'AbortError' | 'NetworkError'): Error {
  const error = new Error(message)
  error.name = name
  return error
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
    if (isTimeout(combined)) throw requestError(options.messages.timeout(options.timeoutMs), 'TimeoutError')
    if (combined.aborted) throw requestError(options.messages.canceled?.() ?? '请求被取消', 'AbortError')
    if (options.messages.network !== undefined) throw requestError(options.messages.network(error), 'NetworkError')
    throw error
  }
}

/** 重试预算：默认最多 3 次，退避 300ms 起、每次翻倍、封顶 3s。 */
export interface RetryOptions {
  /** 含首次的总尝试次数，默认 3 */
  attempts?: number
  /** 首次退避毫秒数，默认 300 */
  baseDelayMs?: number
  /** 单次退避上限毫秒数，默认 3000 */
  maxDelayMs?: number
}

/** 这些状态码代表「等一会儿再来」，而不是请求本身有问题。 */
function isRetryableStatus(status: number): boolean {
  return status === 408 || status === 425 || status === 429 || status >= 500
}

/**
 * 429 常带 Retry-After：秒数或 HTTP 日期。
 * 上限压到 5 秒 —— 用户还在终端前等着，不能真按服务端的「一小时后」去睡。
 */
function retryAfterMs(response: Response): number | undefined {
  const raw = response.headers.get('retry-after')
  if (raw === null) return undefined
  const seconds = Number(raw)
  if (Number.isFinite(seconds) && seconds >= 0) return Math.min(Math.round(seconds * 1000), 5000)
  const at = Date.parse(raw)
  return Number.isNaN(at) ? undefined : Math.max(0, Math.min(at - Date.now(), 5000))
}

/** 指数退避加一点抖动，避免几个请求同时醒来又同时撞上去。 */
function backoffMs(attempt: number, baseDelayMs: number, maxDelayMs: number): number {
  const raw = baseDelayMs * 2 ** (attempt - 1)
  return Math.min(maxDelayMs, Math.round(raw + Math.random() * raw * 0.25))
}

/** 可被取消的等待：signal 中断时立刻返回，让下一次 sendRequest 自己抛 AbortError。 */
function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.resolve()
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    function onAbort(): void {
      clearTimeout(timer)
      resolve()
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

/**
 * 在 sendRequest 之上加退避重试。
 *
 * 只重试「可能过一会儿就好」的失败：429、408、425、5xx，以及 DNS/TLS/连接重置。
 * 超时和用户取消不重试 —— 前者再试一次大概率还是超时（白等一个 timeout），
 * 后者是用户已经不想等了。
 *
 * 非 2xx 但不可重试时原样返回 Response，让上层按自己的语义解释状态码。
 */
export async function sendRequestWithRetry(
  input: string | URL,
  init: RequestInit,
  options: {
    timeoutMs: number
    signal?: AbortSignal
    messages: RequestMessages
    retry?: RetryOptions
  },
): Promise<Response> {
  const attempts = Math.max(1, options.retry?.attempts ?? 3)
  const baseDelayMs = Math.max(50, options.retry?.baseDelayMs ?? 300)
  const maxDelayMs = Math.max(baseDelayMs, options.retry?.maxDelayMs ?? 3000)
  let lastError: unknown

  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const response = await sendRequest(input, init, options)
      if (!isRetryableStatus(response.status) || attempt === attempts) return response
      // 丢掉的响应要把 body 放掉，否则这条连接一直挂着
      if (response.body !== null) await response.body.cancel().catch(() => undefined)
      await sleep(retryAfterMs(response) ?? backoffMs(attempt, baseDelayMs, maxDelayMs), options.signal)
    } catch (error) {
      lastError = error
      const name = error instanceof Error ? error.name : ''
      if (name === 'TimeoutError' || name === 'AbortError' || attempt === attempts) throw error
      await sleep(backoffMs(attempt, baseDelayMs, maxDelayMs), options.signal)
    }
  }

  throw lastError ?? new Error('请求失败')
}
