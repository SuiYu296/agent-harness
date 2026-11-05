/**
 * src/main.ts —— 骨架自检入口
 *
 * 只做三件事：
 *   1. 让 tsc 编译通过（验证拍平后的相对路径能解析）；
 *   2. 让 Node 在运行时真正 import 一遍各模块（验证 ESM 解析、循环依赖没炸）；
 *   3. 建一个 Cordis Context，确认框架本体可用。
 */
import { Context } from '@deepseek-ai/cordis'
import * as agent from './core/agent/index.ts'
import * as agentLoop from './core/agent-loop/index.ts'
import * as scope from './core/scope/index.ts'
import * as session from './core/session/index.ts'
import * as systemPrompt from './core/system-prompt/index.ts'
import * as tools from './core/tools/index.ts'
import * as llm from './core/llm/index.ts'

const modules: Record<string, unknown> = {
  agent,
  'agent-loop': agentLoop,
  scope,
  session,
  'system-prompt': systemPrompt,
  tools,
  llm,
}

const ctx = new Context()

console.log('Cordis Context:', ctx.constructor.name)
console.log('Node 版本:', process.version)
console.log('已加载模块:')
for (const [name, mod] of Object.entries(modules)) {
  const count = Object.keys(mod as object).length
  console.log(`  - ${name.padEnd(14)} ${count} 个导出`)
}
console.log('骨架自检通过。')
