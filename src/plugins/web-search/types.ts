/**
 * web-search 的公共词汇。
 *
 * 刻意和 Tavily 的原始字段不一样：Tavily 给的是 content / score / published_date，
 * 模型真正用得上的只有「标题、链接、一段摘要」。翻译发生在 client.ts，
 * 所以这里定的是我们自己的形状，改供应商不影响这两个接口。
 */
import type { RetryOptions } from '../utils/index.ts'

/** 一条搜索结果。 */
export interface SearchHit {
  title: string
  url: string
  snippet: string
}

/** 工具的规范输出，也是 output.schema 描述的那个对象。 */
export interface SearchPayload {
  query: string
  answer: string
  hits: SearchHit[]
}

/** 装配时可覆盖的默认值。 */
export interface WebSearchConfig {
  /** 由装配层传入（app/config 读 TAVILY_API_KEY）；空视为没有 key，工具不注册 */
  apiKey?: string
  /** 单次请求超时，默认 20 秒 */
  timeoutMs?: number
  /** 模型没写 max_results 时的默认条数 */
  defaultMaxResults?: number
  /** 429/5xx/网络错误的退避重试参数 */
  retry?: RetryOptions
}

/** 一次检索的入参（已由工具层校验过）。 */
export interface SearchRequest {
  query: string
  maxResults?: number
}
