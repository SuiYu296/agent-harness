/**
 * views.ts —— 命令的整段输出
 *
 * 这里只有「把 runtime 的只读状态拼成文字」，不改任何状态、不读键盘。
 * 放在 index.ts 之外，命令分支就只剩判断与状态变更，读起来是一张表。
 */
import type { Runtime } from './runtime.ts'
import { bold, cyan, dim } from './style.ts'

export const HELP = `
${bold('命令')}
  /help           显示这份说明
  /model          查看当前模型与用法
  /model <id>     换当前 provider 下的模型
  /model <p>/<id> 换到另一个已注册的 provider
  /preset         看这次装配用了哪个预设、装了什么
  /trace          开关事件追踪（工具调用细节）
  /reasoning      开关思考过程
  /exit           退出

${bold('输入')}
  直接打字回车，可以连续多轮，上下文自动保留。
  生成中按 Esc 或 Ctrl+C 中断这一轮。
`.trim()

/** `/model` 不带参数：当前是谁、怎么换、有哪些 provider */
export function modelView(runtime: Runtime): string {
  return [
    '',
    `  ${dim('当前')} ${cyan(`${runtime.provider}/${runtime.model}`)}`,
    '',
    `  ${dim('用法')}`,
    `    /model ${dim('<模型id>')}             换当前 provider 下的模型`,
    `    /model ${dim('<provider>/<模型id>')}  换到另一个已注册的 provider`,
    '',
    `  ${dim(`已注册 provider：${runtime.registeredProviders.join('、')}`)}`,
    '',
    '',
  ].join('\n')
}

/** `/preset`：这次到底装了什么，以及怎么换 */
export function presetView(runtime: Runtime): string {
  const plugins = runtime.pluginIds.map((id, index) => `    ${dim(`${index + 1}.`)} ${id}`).join('\n')
  const tools = runtime.toolIds.map((id) => `    ${id}`).join('\n')
  return [
    '',
    `  ${dim('预设')} ${cyan(runtime.preset)} ${dim(`· ${runtime.presetLabel}`)}`,
    `  ${dim(`来源 ${runtime.presetSource}`)}`,
    '',
    `  ${dim('插件')}`,
    plugins,
    '',
    `  ${dim('工具')}`,
    tools === '' ? `    ${dim('（无）')}` : tools,
    '',
    `  ${dim('换预设：DSH_PRESET=minimal ./dsh   或   ./dsh --preset minimal')}`,
    '',
    '',
  ].join('\n')
}
