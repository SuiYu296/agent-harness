/**
 * 插件层共用的文本处理。
 *
 * 从外网拿回来的东西有两个共同毛病：空白多、长度不可控。直接塞进上下文既费
 * token 又容易把模型注意力带偏，所以统一在这里压一遍、截一刀。
 *
 * 只放纯函数：不读环境、不发请求、不打日志。谁都能放心引。
 */

/** 把连续空白压成单个空格，超过 limit 就从尾巴截掉。 */
export function squash(text: string, limit: number): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  return flat.length <= limit ? flat : `${flat.slice(0, limit)}…`
}

/** 保留换行的软截断：给正文用，不要把段落揉成一行。 */
export function clipLines(text: string, limit: number): string {
  const trimmed = text.trim()
  if (trimmed.length <= limit) return trimmed
  const cut = trimmed.slice(0, limit)
  const lastBreak = cut.lastIndexOf('\n')
  return `${lastBreak > limit * 0.6 ? cut.slice(0, lastBreak) : cut}…`
}

/** 空串 → 占位符，避免模型看到一行空白以为工具没返回。 */
export function orPlaceholder(text: string, placeholder = '（空）'): string {
  return text.trim() === '' ? placeholder : text
}
