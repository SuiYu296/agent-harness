/**
 * get_time 对模型暴露的契约：名字、说明、入参（没有）、输出结构、结果怎么渲染。
 *
 * 这个工具不联网也不读盘，所以目录里没有 client.ts —— 契约与装配两个文件就够。
 */
import type { ContentBlock } from '../../core/llm/types.ts'
import type { JsonSchemaNode } from '../../core/tools/json-schema.ts'

export const TOOL_NAME = 'get_time'

export const DESCRIPTION = '返回当前的日期与时间（ISO 8601 字符串）'

/** 没有参数，显式写空对象：模型才知道不用自己编参数。 */
export const PARAMETERS: Record<string, unknown> = {
  type: 'object',
  properties: {},
  additionalProperties: false,
}

export const OUTPUT_SCHEMA: JsonSchemaNode = {
  type: 'object',
  properties: { iso: { type: 'string' } },
  required: ['iso'],
  additionalProperties: false,
}

export function renderTime(_args: unknown, value: unknown): ContentBlock[] {
  return [{ type: 'text', text: `当前时间是 ${String((value as { iso?: string }).iso ?? '')}` }]
}
