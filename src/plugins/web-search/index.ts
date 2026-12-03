/**
 * web-search 插件入口。
 *
 * 只做装配：把 schema（模型看的）和 client（网络看的）拼成一个 ToolDefinition，
 * 外加一个「key 在不在」的自检。这里不出现 URL、不出现状态码、不出现提示词。
 *
 * 装配层（runtime.ts 的 createToolFactories）只从本文件引入，不碰内部文件名——
 * 以后把 client 拆成 client/ 目录，上层一行都不用改。
 *
 * 用完 defineTool 而不是手写对象：手写的定义在 core 眼里只是「一个可执行的东西」，
 * 入参没有任何人校验（validateArgs 只在 defineTool 内部被调用）。走 defineTool 之后，
 * 模型给错类型、漏必填、传畸形 JSON，都会在执行前变成 ToolArgsError 回给模型，
 * 而不是一路透传到 Tavily。
 */
import type { ToolDefinition } from '../../core/tools/contracts.ts'
import { defineTool } from '../../core/tools/schema.ts'
import { hasTavilyKey, searchTavily } from './client.ts'
import { DESCRIPTION, OUTPUT_SCHEMA, PARAMETERS, TOOL_NAME, renderWebSearch } from './schema.ts'
import type { SearchPayload, WebSearchConfig } from './types.ts'

/** 启动时用它决定要不要注册：没有 key 就不该让模型看见这个工具。 */
export function hasWebSearchKey(config: WebSearchConfig = {}): boolean {
  return hasTavilyKey(config)
}

export function createWebSearchTool(config: WebSearchConfig = {}): ToolDefinition {
  return defineTool({
    name: TOOL_NAME,
    description: DESCRIPTION,
    parameters: PARAMETERS,
    output: {
      schema: OUTPUT_SCHEMA,
      render: renderWebSearch,
    },

    async execute(args, exec): Promise<SearchPayload> {
      // 类型和必填已经由 defineTool 拦过；这里只处理「全空白」这种语义上的空。
      const query = args.query.trim()
      if (query === '') throw new Error(`${TOOL_NAME} 需要一个非空的 query`)

      return await searchTavily(
        { query, maxResults: args.max_results },
        config,
        exec.signal,
      )
    },
  })
}

export type { SearchHit, SearchPayload, WebSearchConfig } from './types.ts'
