/**
 * web-search 的网络层：只认 Tavily 的 HTTP，不认识 ToolDefinition。
 *
 * 所有「失败怎么说人话」的判断都收在这里：401 是 key 不对、429 是配额、
 * 超时要说清多少毫秒。上层拿到的是已经分类过的错误，不需要再看状态码。
 *
 * 超时/取消/连不上这三类由 utils 的 sendRequest 统一收口，这里只提供文案。
 *
 * 不读环境变量：key 由装配层从 app/config 取好后传进来（见 createWebSearchTool），
 * 这样 plugins 层不依赖 app 层，工具可以脱离这个 TUI 单独使用。
 */
import { clampInt, failureText, sendRequestWithRetry, squash } from '../utils/index.ts'
import { TOOL_NAME } from './schema.ts'
import type { SearchHit, SearchPayload, SearchRequest, WebSearchConfig } from './types.ts'

const ENDPOINT = 'https://api.tavily.com/search'
const DEFAULT_TIMEOUT_MS = 20_000
const DEFAULT_MAX_RESULTS = 5
/** 入参边界：和 schema 的 description 保持一致，模型越界就在这里夹紧。 */
const MIN_RESULTS = 1
const MAX_RESULTS = 20

/** 裁剪上限：标题短、摘要在中、综合答案最长。 */
const MAX_TITLE = 200
const MAX_SNIPPET = 400
const MAX_ANSWER = 1200

interface TavilyResult {
  title?: string
  url?: string
  content?: string
}

interface TavilyResponse {
  query?: string
  answer?: string
  results?: TavilyResult[]
}

/** 启动时用：判断 key 在不在，决定要不要注册这个工具。 */
export function hasTavilyKey(config: WebSearchConfig = {}): boolean {
  return config.apiKey !== undefined && config.apiKey !== ''
}

/**
 * 转成模型能读的形状，同时做本地防线：空链接丢掉、同一地址只留第一条、最多 limit 条。
 *
 * Tavily 正常会按 max_results 返回，但不该把「上游守规矩」当成自己的保证：一旦它返回
 * 超量、空 url 或重复项，这些会直接进上下文——模型还真可能引用一条空链接当来源。
 * 夹紧后的 maxResults 之前只作为请求参数发出去，返回值这边没有对应裁剪。
 */
function toHits(rows: readonly TavilyResult[], limit: number): SearchHit[] {
  const seen = new Set<string>()
  const hits: SearchHit[] = []
  for (const item of rows) {
    const url = (item.url ?? '').trim()
    if (url === '' || seen.has(url)) continue
    seen.add(url)
    hits.push({
      title: squash(item.title ?? '(无标题)', MAX_TITLE),
      url,
      snippet: squash(item.content ?? '', MAX_SNIPPET),
    })
    if (hits.length >= limit) break
  }
  return hits
}

/**
 * 发一次检索。
 *
 * 参数校验不在这里：query 空不空由工具层先判掉，这里只处理「调用方给了什么、
 * 网络回了什么」。
 */
export async function searchTavily(
  request: SearchRequest,
  config: WebSearchConfig,
  signal: AbortSignal | undefined,
): Promise<SearchPayload> {
  const timeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const maxResults = clampInt(request.maxResults, MIN_RESULTS, MAX_RESULTS, config.defaultMaxResults ?? DEFAULT_MAX_RESULTS)
  const apiKey = config.apiKey ?? ''
  // 正常路径不会走到这里：没有 key 时装配层根本不注册这个工具。
  // 留一条明确报错，方便有人绕过装配层直接调 client。
  if (apiKey === '') throw new Error(`${TOOL_NAME} 缺少 TAVILY_API_KEY（应由装配层传入）`)

  const response = await sendRequestWithRetry(
    ENDPOINT,
    {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        query: request.query,
        max_results: maxResults,
        search_depth: 'basic',
        include_answer: true,
        topic: 'general',
      }),
    },
    {
      timeoutMs,
      signal,
      messages: {
        timeout: (ms) => `${TOOL_NAME} 超时（${ms}ms），换个短一点的查询或稍后再试`,
        canceled: () => `${TOOL_NAME} 被取消`,
      },
      retry: config.retry,
    },
  )

  if (!response.ok) {
    const detail = await failureText(response)
    if (response.status === 401 || response.status === 403) {
      throw new Error(`${TOOL_NAME} 鉴权失败：TAVILY_API_KEY 无效或无权访问`)
    }
    if (response.status === 429) throw new Error(`${TOOL_NAME} 超出 Tavily 配额或频率限制`)
    if (response.status >= 500) throw new Error(`${TOOL_NAME} 服务端错误：HTTP ${response.status} ${detail}`)
    throw new Error(`${TOOL_NAME} 失败：HTTP ${response.status} ${detail}`)
  }

  const data = (await response.json()) as TavilyResponse
  return {
    query: data.query ?? request.query,
    answer: squash(data.answer ?? '', MAX_ANSWER),
    hits: toHits(data.results ?? [], maxResults),
  }
}
