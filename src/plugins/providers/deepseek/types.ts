/**
 * deepseek 适配器的对外选项。
 *
 * 只描述「连哪、拿什么 key、最多输出多少」，不涉及协议：协议在 messages.ts / sse.ts，
 * 失败映射在 failure.ts，adapter.ts 只负责把三样拼起来发请求。
 */
/** 思考模式开关；undefined 表示请求里不带这个字段，由服务端决定 */
export type ThinkingMode = 'enabled' | 'disabled'

export interface DeepSeekAdapterOptions {
  /** 例如 https://api.deepseek.com/anthropic */
  baseUrl: string
  apiKey: string
  /** 单次请求的输出上限，缺省 8192。 */
  maxTokens?: number
  /** 供应商路由名，默认 deepseek。 */
  providerName?: string
  /**
   * 思考模式。不传就不发字段：DeepSeek 官方默认开、effort=high。
   * 传 'disabled' 才会显式关掉（省时间省钱，代价是没有思维链）。
   */
  thinking?: ThinkingMode
}

export const DEFAULT_MAX_TOKENS = 8192
