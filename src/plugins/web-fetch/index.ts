/**
 * web-fetch 插件入口。
 *
 * 装配层只从本文件引入；URL 解析、内容类型、HTML 清洗都在 client / extract 里，
 * 这里只负责把 schema 和网络层拼成一个 ToolDefinition。
 *
 * 这个工具不需要 key，所以没有 has*Key 之类的自检 —— 只要预设里写了就注册。
 */
import type { ToolDefinition } from '../../core/tools/contracts.ts'
import { fetchPage } from './client.ts'
import { DESCRIPTION, OUTPUT_SCHEMA, PARAMETERS, TOOL_NAME, renderWebFetch } from './schema.ts'
import type { FetchPayload, WebFetchConfig } from './types.ts'

export function createWebFetchTool(config: WebFetchConfig = {}): ToolDefinition {
  return {
    name: TOOL_NAME,
    description: DESCRIPTION,
    parameters: PARAMETERS,
    output: {
      schema: OUTPUT_SCHEMA,
      render: renderWebFetch,
    },

    async execute(rawArgs: unknown, exec: { signal: AbortSignal }): Promise<FetchPayload> {
      const args = rawArgs as { url?: string; max_chars?: number }
      return await fetchPage(
        { url: (args.url ?? '').trim(), maxChars: args.max_chars },
        config,
        exec.signal,
      )
    },
  }
}

export type { FetchPayload, WebFetchConfig } from './types.ts'
export { extractHtml, extractImages, extractPlain } from './extract.ts'
