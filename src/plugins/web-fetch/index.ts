/**
 * web-fetch 插件入口。
 *
 * 装配层只从本文件引入；URL 解析、内容类型、HTML 清洗都在 client / extract 里，
 * 这里只负责把 schema 和网络层拼成一个 ToolDefinition。
 *
 * 这个工具不需要 key，所以没有 has*Key 之类的自检 —— 只要预设里写了就注册。
 *
 * 和 web-search 一样走 defineTool：手写对象的 execute 没人校验入参，
 * url 缺失、max_chars 传成字符串都会一路穿到 client。
 */
import type { ToolDefinition } from '../../core/tools/contracts.ts'
import { defineTool } from '../../core/tools/schema.ts'
import { fetchPage } from './client.ts'
import { DESCRIPTION, OUTPUT_SCHEMA, PARAMETERS, TOOL_NAME, renderWebFetch } from './schema.ts'
import type { FetchPayload, WebFetchConfig } from './types.ts'

export function createWebFetchTool(config: WebFetchConfig = {}): ToolDefinition {
  return defineTool({
    name: TOOL_NAME,
    description: DESCRIPTION,
    parameters: PARAMETERS,
    output: {
      schema: OUTPUT_SCHEMA,
      render: renderWebFetch,
    },

    async execute(args, exec): Promise<FetchPayload> {
      // 类型和必填由 defineTool 拦；空串和协议是否合法留给 client（它要报具体地址）。
      return await fetchPage(
        { url: args.url.trim(), maxChars: args.max_chars },
        config,
        exec.signal,
      )
    },
  })
}

export type { FetchPayload, WebFetchConfig } from './types.ts'
export { extractHtml, extractImages, extractPlain } from './extract.ts'
