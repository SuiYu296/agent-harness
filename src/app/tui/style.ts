/**
 * style.ts —— 配色与整行样式
 *
 * 只回答两件事：这次输出要不要上色、某个片段用什么颜色。
 * 判断集中在这里，index.ts（实时渲染）与 views.ts（命令输出）共用同一套，
 * 不会出现「正文有色、帮助文本没色」这种半上色状态。
 *
 * NO_COLOR / FORCE_COLOR 的语义跟大多数 CLI 一致：前者优先，后者可强制。
 */

export const useColor =
  process.env.NO_COLOR === undefined &&
  (process.stdout.isTTY === true || process.env.FORCE_COLOR !== undefined)

export const paint = (code: string) => (text: string) => (useColor ? `\x1b[${code}m${text}\x1b[0m` : text)

/** 辅助信息：提示符、耗时、来源行 */
export const dim = paint('2')
/** 标题、产品名 */
export const bold = paint('1')
/** 模型名、预设名这类「当前值」 */
export const cyan = paint('36')
/** 工具名：截图里要看得清，所以不用 dim */
export const green = paint('32')
/** 参数、耗时这类正文之外的细节 */
export const gray = paint('37')
/** 失败 */
export const red = paint('31')

// 有些伪终端会把 columns 报成 0，必须兜底，否则分隔线长度为 0
const columns = process.stdout.columns !== undefined && process.stdout.columns > 0 ? process.stdout.columns : 80

/** 状态栏上方的分隔线：太窄的终端至少 40 列，太宽的封顶 92 列 */
export const RULE = cyan('─'.repeat(Math.max(40, Math.min(columns, 92))))
