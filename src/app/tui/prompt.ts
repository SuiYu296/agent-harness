/**
 * prompt.ts —— TUI 追加给模型的规矩
 *
 * 只写"这个环境里该怎么做事"，不写工具怎么实现。
 * order 取一个很大的值，保证排在 core 自带身份段之后。
 */
import type { Context } from '@deepseek-ai/cordis'

export const BEHAVIOR_TEXT = [
  '你在一个命令行终端里和用户对话。',
  '',
  '行为要求：',
  '1. 用中文回答，除非用户用别的语言。',
  '2. 涉及实时信息、具体数字、人名职务、新闻时，先用 web-search 查，不要凭记忆回答。',
  '3. 用户给了具体链接、或搜索摘要不足以支撑结论时，用 web-fetch 抓原文核对；只转述抓到的东西。',
  '4. 引用搜索结果或网页时给出链接；搜不到、抓不到就直说，不要编造。',
  '5. 回答保持简短，先给结论再给依据，不要复述工具返回的原文。',
  '6. 一次任务里同一个意思不要反复搜，换措辞重试最多两次。',
].join('\n')

export function installBehaviorPrompt(ctx: Context): () => void {
  const prompt = ctx.get('systemPrompt')
  if (prompt === undefined) throw new Error('systemPrompt 服务缺失')
  return prompt.section({
    name: 'tui:behavior',
    order: 900,
    text: BEHAVIOR_TEXT,
  })
}
