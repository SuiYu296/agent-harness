/**
 * 提供商表 —— 「名字 → 端点 → 密钥变量 → 默认模型」只有这一处。
 *
 * 命名约定（重要）：变量名前缀 = provider 名，一个变量只属于一家，不互相兜底。
 *   <PROVIDER>_API_KEY / <PROVIDER>_BASE_URL / <PROVIDER>_MODEL
 *
 * 加一个 Anthropic 兼容的厂商：往 PROVIDERS 里加一条，不用写 adapter。
 * 加同一家的新模型：往 models 里加名字（只影响 /model 的展示，不参与校验）。
 * 加一个不同协议的厂商：先在 plugins/providers/<名字>/ 写 adapter，再在这里声明 protocol。
 */

export type ProviderProtocol = 'anthropic'

export interface ProviderSpec {
  /** 对话里用的名字：/model <id>/<model> */
  readonly id: string
  /** 给人看的名字 */
  readonly label: string
  /** 协议实现，决定装配层 new 哪个 adapter */
  readonly protocol: ProviderProtocol
  /** 密钥变量名，例：BAILIAN_API_KEY */
  readonly apiKeyEnv: string
  /** 端点变量名，例：BAILIAN_BASE_URL */
  readonly baseUrlEnv: string
  /** 变量没设时用的默认端点 */
  readonly baseUrl: string
  /** 默认模型变量名 */
  readonly modelEnv: string
  /**
   * 思考模式开关变量名，例：DEEPSEEK_THINKING。
   * 不设 = 不发这个字段，交给服务端默认（DeepSeek 目前默认开、effort=high）。
   * 设成 disabled 才显式关闭。
   */
  readonly thinkingEnv: string
  /** 变量没设时用的默认模型 */
  readonly defaultModel: string
  /** 常用模型，只用于 /model 展示，写错不影响调用 */
  readonly models: readonly string[]
}

export const PROVIDERS: readonly ProviderSpec[] = [
  {
    id: 'bailian',
    label: '阿里百炼',
    protocol: 'anthropic',
    apiKeyEnv: 'BAILIAN_API_KEY',
    baseUrlEnv: 'BAILIAN_BASE_URL',
    baseUrl: 'https://dashscope.aliyuncs.com/apps/anthropic',
    modelEnv: 'BAILIAN_MODEL',
    defaultModel: 'deepseek-v4.1-flash',
    thinkingEnv: 'BAILIAN_THINKING',
    // 百炼控制台的 Model ID 直接往这里加，例如 qwen 系列
    models: ['deepseek-v4.1-flash'],
  },
  {
    id: 'deepseek',
    label: 'DeepSeek 官方',
    protocol: 'anthropic',
    apiKeyEnv: 'DEEPSEEK_API_KEY',
    baseUrlEnv: 'DEEPSEEK_BASE_URL',
    baseUrl: 'https://api.deepseek.com/anthropic',
    modelEnv: 'DEEPSEEK_MODEL',
    defaultModel: 'deepseek-chat',
    thinkingEnv: 'DEEPSEEK_THINKING',
    models: ['deepseek-chat', 'deepseek-reasoner'],
  },
]

export function findProvider(id: string): ProviderSpec | undefined {
  return PROVIDERS.find((spec) => spec.id === id)
}

export function providerIds(): string[] {
  return PROVIDERS.map((spec) => spec.id)
}
