/**
 * deepseek provider 的出口。
 *
 * 外部（runtime.ts、probe、测试）只从 index.ts 引入，不直接点内部文件：
 * 内部怎么拆是这个目录自己的事，改文件名不该波及装配层。
 */
export { DeepSeekAdapter } from './adapter.ts'
export { buildRequestBody } from './messages.ts'
export { parseSse } from './sse.ts'
export { pickCode, readFailure, httpFailure } from './failure.ts'
export { DEFAULT_MAX_TOKENS } from './types.ts'
export type { DeepSeekAdapterOptions } from './types.ts'
