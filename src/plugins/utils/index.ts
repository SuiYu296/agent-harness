/**
 * utils 的出口。
 *
 * 插件里一律 `from '../utils/index.ts'`，不直接点文件名：
 * 以后把 text/http/args 再拆细，改的只是这里一行。
 */
export { squash, clipLines, orPlaceholder } from './text.ts'
export { failureText, withTimeout, isTimeout, sendRequest, sendRequestWithRetry } from './http.ts'
export { clampInt } from './args.ts'
export type { RequestMessages, RetryOptions } from './http.ts'
