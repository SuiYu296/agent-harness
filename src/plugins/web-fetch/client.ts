/**
 * web-fetch 的网络层：取一个 URL 的正文。
 *
 * 与 web-search 的 client 分工一致：这里只关心 HTTP 与内容类型，
 * 不认识 ToolDefinition，也不写提示词。
 *
 * 两个取舍写在代码里而不是文档里：
 *   - 跟随重定向，并把最终 URL 回给模型（短链、http→https 很常见）；
 *   - 非文本内容不硬解析，直接报「这是什么类型」，让模型换一个地址。
 */
import { failureText, isTimeout, withTimeout } from '../utils/index.ts'
import { TOOL_NAME } from './schema.ts'
import { extractHtml, extractPlain } from './extract.ts'
import type { FetchPayload, FetchRequest, WebFetchConfig } from './types.ts'

const DEFAULT_TIMEOUT_MS = 15_000
const DEFAULT_MAX_CHARS = 4_000
/** 大多数站点会拦没有 UA 的请求，给一个能看出是谁在抓的 UA。 */
const DEFAULT_USER_AGENT = 'agent-harness/0.1 (CLI; +https://github.com)'
/** 硬上限：再大的页面也不读进来，直接截断 */
const HARD_LIMIT_BYTES = 4 * 1024 * 1024

function parseUrl(raw: string): URL {
  const text = raw.trim()
  if (text === '') throw new Error(`${TOOL_NAME} 需要一个非空的 url`)
  let url: URL
  try {
    url = new URL(text)
  } catch {
    throw new Error(`${TOOL_NAME} 的 url 不是合法地址：${text}`)
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`${TOOL_NAME} 只支持 http/https，收到的是 ${url.protocol}`)
  }
  return url
}

/** 按 content-type 决定怎么抽正文；不是文本就直接失败。 */
function toPayload(url: string, contentType: string, raw: string, maxChars: number): FetchPayload {
  const type = contentType.toLowerCase()
  const isHtml = type === '' || type.includes('html') || type.includes('xml')
  const isText = isHtml || type.startsWith('text/') || type.includes('json')

  if (!isText) {
    throw new Error(`${TOOL_NAME} 拿到的是 ${type || '未知类型'}，不是网页或文本，换一个地址试试`)
  }

  const extracted = isHtml ? extractHtml(raw) : extractPlain(raw)
  const truncated = extracted.text.length > maxChars
  const text = truncated ? extracted.text.slice(0, maxChars) : extracted.text

  return {
    url,
    title: extracted.title,
    text: text === '' ? '（页面没有可读正文，可能是纯框架页或需要登录）' : text,
    truncated,
    contentType: type === '' ? '(未声明)' : type,
  }
}

/** 抓一次网页。 */
export async function fetchPage(
  request: FetchRequest,
  config: WebFetchConfig,
  signal: AbortSignal | undefined,
): Promise<FetchPayload> {
  const target = parseUrl(request.url)
  const timeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const maxChars = request.maxChars ?? config.defaultMaxChars ?? DEFAULT_MAX_CHARS
  const combined = withTimeout(signal, timeoutMs)

  let response: Response
  try {
    response = await fetch(target, {
      method: 'GET',
      redirect: 'follow',
      headers: {
        'user-agent': config.userAgent ?? DEFAULT_USER_AGENT,
        'accept': 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5',
        'accept-language': 'zh-CN,zh;q=0.9,en;q=0.8',
      },
      signal: combined,
    })
  } catch (error) {
    if (isTimeout(combined)) throw new Error(`${TOOL_NAME} 超时（${timeoutMs}ms）：${target.href}`)
    if (combined.aborted) throw new Error(`${TOOL_NAME} 被取消`)
    throw new Error(`${TOOL_NAME} 连不上：${error instanceof Error ? error.message : String(error)}`)
  }

  if (!response.ok) {
    const detail = await failureText(response)
    if (response.status === 401 || response.status === 403) {
      throw new Error(`${TOOL_NAME} 被站点拒绝（HTTP ${response.status}），可能需要登录或换 UA：${target.href}`)
    }
    if (response.status === 404) throw new Error(`${TOOL_NAME} 页面不存在（404）：${target.href}`)
    if (response.status === 429) throw new Error(`${TOOL_NAME} 被站点限流（429），稍后再试`)
    if (response.status >= 500) throw new Error(`${TOOL_NAME} 站点服务端错误：HTTP ${response.status} ${detail}`)
    throw new Error(`${TOOL_NAME} 失败：HTTP ${response.status} ${detail}`)
  }

  const declared = Number(response.headers.get('content-length') ?? '0')
  if (declared > HARD_LIMIT_BYTES) {
    throw new Error(`${TOOL_NAME} 页面太大（${Math.round(declared / 1024 / 1024)}MB），超过 4MB 上限`)
  }

  const raw = await response.text()
  return toPayload(
    response.url === '' ? target.href : response.url,
    response.headers.get('content-type') ?? '',
    raw,
    maxChars,
  )
}
