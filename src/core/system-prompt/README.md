# core/system-prompt

上游包：`@deepseek-ai/dsh-system-prompt` @ 0.2.2-alpha.2

System prompt assembly registry for the DeepSeek Harness

## 各文件职责

| 文件 | 行数 | 职责 | 运行时导出 | 仅类型导出 |
|---|---|---|---|---|
| `index.ts` | 700 | Registry for ordered system sections, dynamic context, tool schemas, and prompt variables. | `PERSONA_PREFIX_SECTION`、`PERSONA_SUFFIX_SECTION`、`TOOL_ORDER_REST`、`renderPrompt`、`renderContextSnapshot`、`joinContextSections` 等 | `AssembleContext`、`PromptSection`、`PromptContext`、`AssembledSection`、`AssembledContext`、`ToolProviderResult` 等 |

## 对外依赖（src 之外）

| 依赖 | 说明 |
|---|---|
| `@deepseek-ai/cordis` | npm 依赖，框架本体 |
| `@deepseek-ai/dsh-llm` | 本工程 `src/core/llm` |
| `@deepseek-ai/dsh-scope` | 本工程 `src/core/scope` |
