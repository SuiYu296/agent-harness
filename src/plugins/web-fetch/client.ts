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
import { clampInt, failureText, sendRequest } from '../utils/index.ts'
import { TOOL_NAME } from './schema.ts'
import { extractHtml, extractPlain } from './extract.ts'
import type { FetchPayload, FetchRequest, WebFetchConfig } from './types.ts'

const DEFAULT_TIMEOUT_MS = 15_000
const DEFAULT_MAX_CHARS = 4_000
/** 入参边界：和 schema 的 description 保持一致，模型越界就在这里夹紧。 */
const MIN_CHARS = 500
const MAX_CHARS = 20_000
/** 大多数站点会拦没有 UA 的请求，给一个能看出是谁在抓的 UA。 */
const DEFAULT_USER_AGENT = 'agent-harness/0.1 (CLI; +https://github.com)'
/** 硬上限：再大的页面也不读进来，直接截断 */
const HARD_LIMIT_BYTES = 4 * 1024 * 1024

/**
 * 图片、音频、视频。
 *
 * 这类响应读进来只会是一串乱码，对模型没有任何用处；能回答「这是什么、点开会怎样」
 * 的只有响应头。所以单独走一条分支：不读 body，只回报类型与浏览器的处理方式。
 */
const MEDIA_TYPE = /^(?:image|audio|video)\//

function isMediaType(contentType: string): boolean {
  return MEDIA_TYPE.test(contentType.toLowerCase())
}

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
function toPayload(
  url: string,
  contentType: string,
  raw: string,
  maxChars: number,
  contentDisposition: string,
  bytes: number,
): FetchPayload {
  const type = contentType.toLowerCase()
  const isHtml = type === '' || type.includes('html') || type.includes('xml')
  const isText = isHtml || type.startsWith('text/') || type.includes('json')

  if (!isText) {
    throw new Error(`${TOOL_NAME} 拿到的是 ${type || '未知类型'}，不是网页或文本，换一个地址试试`)
  }

  const extracted = isHtml ? extractHtml(raw, url) : extractPlain(raw)
  const truncated = extracted.text.length > maxChars
  const text = truncated ? extracted.text.slice(0, maxChars) : extracted.text

  return {
    url,
    title: extracted.title,
    text: text === '' ? '（页面没有可读正文，可能是纯框架页或需要登录）' : text,
    images: extracted.images,
    truncated,
    contentType: type === '' ? '(未声明)' : type,
    inline: !/attachment/i.test(contentDisposition),
    contentDisposition,
    bytes,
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
  const maxChars = clampInt(request.maxChars, MIN_CHARS, MAX_CHARS, config.defaultMaxChars ?? DEFAULT_MAX_CHARS)

  const response = await sendRequest(
    target,
    {
      method: 'GET',
      redirect: 'follow',
      headers: {
        'user-agent': config.userAgent ?? DEFAULT_USER_AGENT,
        'accept': 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5',
        'accept-language': 'zh-CN,zh;q=0.9,en;q=0.8',
      },
    },
    {
      timeoutMs,
      signal,
      messages: {
        timeout: (ms) => `${TOOL_NAME} 超时（${ms}ms）：${target.href}`,
        canceled: () => `${TOOL_NAME} 被取消`,
        network: (error) => `${TOOL_NAME} 连不上：${error instanceof Error ? error.message : String(error)}`,
      },
    },
  )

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

  const contentType = response.headers.get('content-type') ?? ''
  const contentDisposition = response.headers.get('content-disposition') ?? ''
  const finalUrl = response.url === '' ? target.href : response.url
  const declared = Number(response.headers.get('content-length') ?? '0')

  // 图片/音视频不读 body：几 MB 二进制对模型没用，而且读了也只会在提取阶段被删光。
  // 决定「点开是显示还是下载」的是 content-disposition，以前这里直接抛错，
  // 模型拿不到这个头，只能按 .jpg 后缀猜 —— 猜错了还会写成「已确认」。
  if (isMediaType(contentType)) {
    return {
      url: finalUrl,
      title: '',
      text: '',
      images: [],
      truncated: false,
      contentType,
      inline: !/attachment/i.test(contentDisposition),
      contentDisposition,
      bytes: declared,
    }
  }

  if (declared > HARD_LIMIT_BYTES) {
    throw new Error(`${TOOL_NAME} 页面太大（${Math.round(declared / 1024 / 1024)}MB），超过 4MB 上限`)
  }

  const raw = await response.text()
  return toPayload(finalUrl, contentType, raw, maxChars, contentDisposition, declared)
}
