/**
 * web-search 的网络层：只认 Tavily 的 HTTP，不认识 ToolDefinition。
 *
 * 所有「失败怎么说人话」的判断都收在这里：401 是 key 不对、429 是配额、
 * 超时要说清多少毫秒。上层拿到的是已经分类过的错误，不需要再看状态码。
 */
import { env, required } from '../../app/config.ts'
import { failureText, isTimeout, squash, withTimeout } from '../utils/index.ts'
import { TOOL_NAME } from './schema.ts'
import type { SearchHit, SearchPayload, SearchRequest, WebSearchConfig } from './types.ts'

const ENDPOINT = 'https://api.tavily.com/search'
const DEFAULT_TIMEOUT_MS = 20_000
const DEFAULT_MAX_RESULTS = 5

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
  if (config.apiKey !== undefined && config.apiKey !== '') return true
  const value = env.TAVILY_API_KEY
  return value !== undefined && value !== ''
}

function toHits(rows: readonly TavilyResult[]): SearchHit[] {
  return rows.map((item) => ({
    title: squash(item.title ?? '(无标题)', MAX_TITLE),
    url: item.url ?? '',
    snippet: squash(item.content ?? '', MAX_SNIPPET),
  }))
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
  const maxResults = request.maxResults ?? config.defaultMaxResults ?? DEFAULT_MAX_RESULTS
  const apiKey = config.apiKey ?? required('TAVILY_API_KEY')
  const combined = withTimeout(signal, timeoutMs)

  let response: Response
  try {
    response = await fetch(ENDPOINT, {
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
      signal: combined,
    })
  } catch (error) {
    if (isTimeout(combined)) throw new Error(`${TOOL_NAME} 超时（${timeoutMs}ms），换个短一点的查询或稍后再试`)
    if (combined.aborted) throw new Error(`${TOOL_NAME} 被取消`)
    throw error
  }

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
    hits: toHits(data.results ?? []),
  }
}
