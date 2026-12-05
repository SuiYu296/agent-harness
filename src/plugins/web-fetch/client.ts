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
import { clampInt, clipLines, failureText, sendRequestWithRetry } from '../utils/index.ts'
import { createFetchCache } from './cache.ts'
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
/** 硬上限：按实际读到的字节算，不信 content-length（分块传输没有，压缩响应给的是压缩后大小） */
const HARD_LIMIT_BYTES = 4 * 1024 * 1024

/** 同 URL 的默认缓存时长：够覆盖一轮追问，又不至于一直拿到旧页面。 */
const DEFAULT_CACHE_TTL_MS = 60_000

/** 进程内缓存实例；抓取是短时行为，模块级共享就够。 */
const CACHE = createFetchCache()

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

/**
 * 把缓存里那份「按 MAX_CHARS 截断过」的结果，按本次请求的 max_chars 再截一次。
 *
 * clipLines 是幂等的：已经短于 maxChars 时原样返回，长于时回退到最近的换行。
 * 注意不能只看 text.length 判断 truncated —— 缓存那份可能是 20000 字的截断版。
 */
function retruncate(payload: FetchPayload, maxChars: number): FetchPayload {
  if (payload.text.length <= maxChars) return payload
  return { ...payload, text: clipLines(payload.text, maxChars), truncated: true }
}

/**
 * 主机名是否指向本机或内网。
 *
 * 只看字面量，不做 DNS 解析 —— 「域名解析到内网」这种 DNS 重绑定管不了，
 * 但网页跳转这种最常见的诱导能挡住。IPv6 的 hostname 带方括号，先剥掉。
 */
export function isPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (host === 'localhost' || host.endsWith('.localhost')) return true

  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host)
  if (v4 !== null) {
    const first = Number(v4[1])
    const second = Number(v4[2])
    if (first === 0 || first === 10 || first === 127) return true
    if (first === 172 && second >= 16 && second <= 31) return true
    if (first === 192 && second === 168) return true
    if (first === 169 && second === 254) return true
    return false
  }

  if (host === '::1' || host === '::') return true
  if (/^f[cd][0-9a-f]{2}:/.test(host)) return true
  if (/^fe[89ab][0-9a-f]:/.test(host)) return true
  return false
}

/**
 * 重定向的落点是否该拒绝。返回原因字符串表示拒绝，undefined 表示放行。
 *
 * 只拦「公网 -> 内网」的跨段：用户自己写 127.0.0.1 说明他知道自己在抓什么，
 * 而一个公网页面把你跳到 169.254.169.254 是另一回事。协议同样复核一次。
 */
export function redirectRisk(from: URL, to: URL): string | undefined {
  if (to.protocol !== 'http:' && to.protocol !== 'https:') {
    return `重定向到不支持的协议（${to.protocol}），只允许 http/https：${to.href}`
  }
  if (isPrivateHost(to.hostname) && !isPrivateHost(from.hostname)) {
    return `重定向到内网地址，已拒绝：${to.href}（起始地址 ${from.href}）`
  }
  return undefined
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
  // 用 clipLines 而不是 slice：硬切可能把一句话劈成两半，clipLines 会回退到最近的
  // 换行（只在超过 60% 位置时才回退），段落边界对模型更友好。
  const text = truncated ? clipLines(extracted.text, maxChars) : extracted.text

  return {
    url,
    title: extracted.title,
    text: text === '' ? '（页面没有可读正文，可能是纯框架页或需要登录）' : text,
    images: extracted.images,
    published: extracted.meta.published,
    author: extracted.meta.author,
    canonical: extracted.meta.canonical,
    truncated,
    contentType: type === '' ? '(未声明)' : type,
    inline: !/attachment/i.test(contentDisposition),
    contentDisposition,
    bytes,
  }
}

/**
 * 按实际读到的字节数读 body，超上限立刻断流。
 *
 * 不能信 content-length：分块传输（chunked）根本没有这个头，压缩响应给的又是压缩后
 * 的大小。这两种情况 declared 都会小到骗过检查，然后 response.text() 把整页一次性
 * 读进内存 —— 4MB 上限形同虚设。所以自己数，超了就 cancel 掉连接再报错。
 */
async function readCapped(response: Response, limit: number): Promise<{ bytes: Uint8Array; size: number }> {
  const body = response.body
  if (body === null) return { bytes: new Uint8Array(0), size: 0 }
  const reader = body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > limit) {
        await reader.cancel().catch(() => undefined)
        throw new Error(`${TOOL_NAME} 页面太大（超过 ${Math.round(limit / 1024 / 1024)}MB 上限），已中断下载`)
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }
  const merged = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    merged.set(chunk, offset)
    offset += chunk.byteLength
  }
  return { bytes: merged, size: total }
}

/**
 * 从 content-type 里取 charset，取不到给空串。
 */
function charsetFromContentType(contentType: string): string {
  const match = /charset\s*=\s*["']?([^"';\s]+)["']?/i.exec(contentType)
  return match?.[1]?.trim() ?? ''
}

/** BOM 优先级最高：有 BOM 就是它，别的声明都可能是错的。 */
function charsetFromBom(bytes: Uint8Array): string {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return 'utf-8'
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return 'utf-16le'
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return 'utf-16be'
  return ''
}

/**
 * 在前 2KB 里找 <meta charset>。
 *
 * 用 latin1 解：单字节映射不会因为截断多字节字符而抛错，而标签本身在任何编码里
 * 都是同一批 ASCII 字节，足够读出声明。
 */
function charsetFromMeta(bytes: Uint8Array): string {
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 2048))
  const direct = /<meta\b[^>]*\bcharset\s*=\s*["']?([^"'>\s;]+)/i.exec(head)
  if (direct?.[1] !== undefined) return direct[1]
  const equiv = /<meta\b[^>]*http-equiv\s*=\s*["']?content-type["']?[^>]*content\s*=\s*["'][^"']*charset\s*=\s*([^"'\s;]+)/i.exec(head)
  return equiv?.[1] ?? ''
}

/**
 * 按「BOM > header > meta > utf-8」解码响应体。
 *
 * 以前固定 utf-8，GBK/Big5 站点整页乱码。Node 的 TextDecoder 原生支持
 * gbk / gb18030 / big5 / shift_jis / euc-kr，不需要 iconv。
 * 未知 label 或解码失败时退回 utf-8，不让一个坏声明把页面废掉。
 */
function decodeBody(bytes: Uint8Array, contentType: string): string {
  const candidates = [
    charsetFromBom(bytes),
    charsetFromContentType(contentType),
    charsetFromMeta(bytes),
  ]
  for (const label of candidates) {
    if (label === '') continue
    try {
      return new TextDecoder(label).decode(bytes)
    } catch {
      // 站点写了个不存在的 charset，继续试下一个
    }
  }
  return new TextDecoder('utf-8').decode(bytes)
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

  // 缓存按 URL 只存一条，存的是按 MAX_CHARS 截断过的版本；命中后必须按本次请求再截一次。
  // 直接把缓存结果返回会串味：先抓 500 字、再要 20000 字，60 秒内拿到的还是那份 500 字，
  // 而且 truncated 也跟着错，模型会以为全文就这么长。
  const cacheTtlMs = config.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS
  const cached = CACHE.get(target.href, cacheTtlMs)
  if (cached !== undefined) return retruncate(cached, maxChars)

  const response = await sendRequestWithRetry(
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
      retry: config.retry,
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
  // 重定向是页面内容能间接控制的一条路：入参只校验了协议，跟随后没有人再看落点。
  // 只拦「公网 -> 内网」这一跨，本地直接抓 127.0.0.1 的用法不受影响。
  if (finalUrl !== target.href) {
    const risk = redirectRisk(target, new URL(finalUrl))
    if (risk !== undefined) throw new Error(`${TOOL_NAME} ${risk}`)
  }
  const declared = Number(response.headers.get('content-length') ?? '0')

  // 图片/音视频不读 body：几 MB 二进制对模型没用，而且读了也只会在提取阶段被删光。
  // 决定「点开是显示还是下载」的是 content-disposition，以前这里直接抛错，
  // 模型拿不到这个头，只能按 .jpg 后缀猜 —— 猜错了还会写成「已确认」。
  if (isMediaType(contentType)) {
    const media: FetchPayload = {
      url: finalUrl,
      title: '',
      text: '',
      images: [],
      truncated: false,
      contentType,
      inline: !/attachment/i.test(contentDisposition),
      contentDisposition,
      bytes: declared,
      published: '',
      author: '',
      canonical: '',
    }
    CACHE.set(target.href, media, cacheTtlMs)
    return media
  }

  // 声明值只用来早退，省一次白下载；真正的上限在 readCapped 里按实际字节卡。
  if (declared > HARD_LIMIT_BYTES) {
    throw new Error(`${TOOL_NAME} 页面太大（${Math.round(declared / 1024 / 1024)}MB），超过 4MB 上限`)
  }

  const { bytes: rawBytes, size } = await readCapped(response, HARD_LIMIT_BYTES)
  // 存到上限，而不是存成本次请求的长度：否则同一地址换个 max_chars 就得重新下载。
  const full = toPayload(finalUrl, contentType, decodeBody(rawBytes, contentType), MAX_CHARS, contentDisposition, size)
  CACHE.set(target.href, full, cacheTtlMs)
  return retruncate(full, maxChars)
}
