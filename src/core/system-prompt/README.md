# core/system-prompt

上游包：`@deepseek-ai/dsh-system-prompt` @ 0.2.2-alpha.2

System prompt assembly registry for the DeepSeek Harness

## 各文件职责

| 文件 | 行数 | 职责 | 运行时导出 | 仅类型导出 |
|---|---|---|---|---|
| `index.ts` | 700 | Registry for ordered system sections, dynamic context, tool schemas, and prompt variables. | `PERSONA_PREFIX_SECTION`、`PERSONA_SUFFIX_SECTION`、`TOOL_ORDER_REST`、`renderPrompt`、`renderContextSnapshot`、`joinContextSections` 等 | `AssembleContext`、`PromptSection`、`PromptContext`、`AssembledSection`、`AssembledContext`、`ToolProviderResult` 等 |

## 内部文件依赖图

箭头从依赖方指向被依赖方。实线表示值导入或未标记 `type` 的重导出，虚线表示类型依赖；同一对文件存在多种关系时合并展示。能够从 `index.ts` 获取接口或函数，不代表其中的服务在运行时调用了这些函数。

当前依赖图包含本目录的 1 个 TypeScript 文件。

```mermaid
graph LR
    f0["index.ts<br/>Registry for ordered system…"]
```

## 对外依赖（src 之外）

| 依赖 | 说明 |
|---|---|
| `@deepseek-ai/cordis` | npm 依赖，框架本体 |
| `@deepseek-ai/dsh-llm` | 本工程 `src/core/llm` |
| `@deepseek-ai/dsh-scope` | 本工程 `src/core/scope` |
