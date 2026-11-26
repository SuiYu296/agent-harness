/**
 * get_time 插件入口。
 *
 * 装配层只从本文件引入，和 web-search / web-fetch 一样遵守「一个插件一个目录」。
 * 工具本身只读系统时间：没有配置、没有密钥、没有网络，所以签名不带 config。
 */
import type { ToolDefinition } from '../../core/tools/contracts.ts'
import { DESCRIPTION, OUTPUT_SCHEMA, PARAMETERS, TOOL_NAME, renderTime } from './schema.ts'

export function createGetTimeTool(): ToolDefinition {
  return {
    name: TOOL_NAME,
    description: DESCRIPTION,
    parameters: PARAMETERS,
    output: {
      schema: OUTPUT_SCHEMA,
      render: renderTime,
    },

    async execute() {
      return { iso: new Date().toISOString() }
    },
  }
}
