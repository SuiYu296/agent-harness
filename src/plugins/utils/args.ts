/**
 * 插件层共用的入参规范化。
 *
 * 模型的数字入参有两条路会失控：一是 schema 里的 minimum/maximum 只是给模型看的
 * 提示（core 的 schema DSL 不支持数值范围，运行时不会拦），二是有人绕过装配层
 * 直接调 client。所以范围一律在使用点夹紧，不依赖上游。
 *
 * 只放纯函数：不读环境、不发请求、不打日志。
 */

/**
 * 把一个「可能是任何东西」的数字夹到闭区间。
 *
 * 非有限数（undefined / NaN / 字符串 / 对象）一律换成 fallback，小数向零取整；
 * fallback 自己越界时也夹进来，保证返回值永远落在 [min, max]。
 */
export function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const truncated = typeof value === 'number' && Number.isFinite(value) ? Math.trunc(value) : Math.trunc(fallback)
  const seed = Number.isFinite(truncated) ? truncated : min
  return Math.min(max, Math.max(min, seed))
}
