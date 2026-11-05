# core/tools

上游包：`@deepseek-ai/dsh-tools` @ 0.2.2-alpha.2

Tool registry and execution pipeline for the DeepSeek Harness

## 各文件职责

| 文件 | 行数 | 职责 | 运行时导出 | 仅类型导出 |
|---|---|---|---|---|
| `batch.ts` | 286 | Schedules one assistant step's tool calls. Exclusive calls form barriers; parallel calls use a bounded rolling pool and are reclassified before start. Dispatch may overlap, while policy, results, a... | `executeToolBatch` | — |
| `contracts.ts` | 392 | Tool definitions and invocation data shared by registries and executors. | `RUN_CODE_NAME`、`ToolActivationError`、`TOOL_ABORTED`、`TOOL_ABORTED_BEFORE_DISPATCH`、`ToolNotFoundError`、`ToolOutputError` | `ToolOutputDefinition`、`ToolDefinition`、`ToolActivationContext`、`ToolRegistrationOptions`、`ResolvedToolSet`、`ToolResult` 等 |
| `events.ts` | 59 | Tool contribution changes and shared execution policy events. | — | — |
| `executor.ts` | 103 | Model tool descriptions and complete batch execution owned by plugins. | `ToolBatchExecutionError`、`ToolExecutorUnavailableError` | `ToolModelInput`、`ToolPromptSection`、`ToolBatchInput`、`ToolCallResult`、`ToolBatchResult`、`ToolExecutor` |
| `index.ts` | 413 | Tool definitions and scoped dispatch to plugin-owned executors. | `ToolsService`、`ToolRuntime`、`*` | — |
| `json-schema.ts` | 657 | Enforced JSON Schema subset shared by tool outputs, generated PTC mode types, subagents, and workflows. The subset accepts any JSON root, an annotation-only schema for unconstrained JSON, one scala... | `JsonSchemaError`、`isPlainJsonRecord`、`isJsonSchemaRecord`、`isPlainJsonArray`、`assertSupportedJsonSchema`、`assertObjectJsonSchema` 等 | `JsonSchemaScalar`、`JsonSchemaType`、`JsonSchemaNode`、`ObjectJsonSchema` |
| `pipeline.ts` | 772 | Shared tool invocation policy, cancellation, and result settlement. | `ToolExecutionPipeline`、`toolErrorMessage`、`executeToolBatch` | `ToolExecutionSource`、`ScheduledToolPreparation`、`ScheduledToolDispatch` |
| `presentation.ts` | 390 | Tool render-intent vocabulary: the provider-neutral types a tool declares via `ToolDefinition.presentCall`/`ToolDefinition.presentResult` to say how one of its calls renders in a UI (an editor's to... | — | `ToolCallKind`、`FileLocation`、`FileDiff`、`ToolCallView`、`GenericCallView`、`TerminalCallView` 等 |
| `schema.ts` | 647 | Unified JSON-value schema DSL, inference, compilation, and tool definition helpers. | `valueSchemaSpecToJsonSchema`、`parameterSchemaSpecToJsonSchema`、`ToolArgsError`、`validateArgs`、`defineTool`、`projectToolSchema` | `ValueSchemaAnnotations`、`StringValueSchemaSpec`、`NumberValueSchemaSpec`、`IntegerValueSchemaSpec`、`BooleanValueSchemaSpec`、`NullValueSchemaSpec` 等 |

## 内部文件依赖图

箭头从依赖方指向被依赖方。实线表示值导入或未标记 `type` 的重导出，虚线表示类型依赖；同一对文件存在多种关系时合并展示。能够从 `index.ts` 获取接口或函数，不代表其中的服务在运行时调用了这些函数。

当前依赖图包含本目录的 9 个 TypeScript 文件。

```mermaid
graph LR
    f0["batch.ts<br/>Schedules one assistant step's…"]
    f1["contracts.ts<br/>Tool definitions and invocation…"]
    f2["events.ts<br/>Tool contribution changes and…"]
    f3["executor.ts<br/>Model tool descriptions and…"]
    f4["index.ts<br/>Tool definitions and scoped…"]
    f5["json-schema.ts<br/>Enforced JSON Schema subset…"]
    f6["pipeline.ts<br/>Shared tool invocation policy…"]
    f7["presentation.ts<br/>Tool render-intent vocabulary…"]
    f8["schema.ts<br/>Unified JSON-value schema DSL…"]
    f0 -->|值导入、类型引用| f1
    f0 -->|值导入、类型引用| f3
    f0 -.->|类型引用| f6
    f1 -.->|类型引用| f5
    f1 -.->|类型引用| f7
    f2 -.->|类型引用| f1
    f2 -.->|类型引用| f4
    f3 -.->|类型引用| f1
    f4 -->|值导入、类型引用、重导出| f1
    f4 -->|值导入、类型引用、重导出| f3
    f4 -->|值导入、重导出| f5
    f4 -->|重导出| f7
    f4 -->|值导入、重导出| f8
    f6 -->|重导出| f0
    f6 -->|值导入、类型引用| f1
    f6 -.->|类型引用| f4
    f6 -->|值导入| f5
    f8 -.->|类型引用| f1
    f8 -->|值导入、类型引用| f5
    f8 -.->|类型引用| f7
```

## 对外依赖（src 之外）

| 依赖 | 说明 |
|---|---|
| `@deepseek-ai/cordis` | npm 依赖，框架本体 |
| `@deepseek-ai/dsh-agent` | 本工程 `src/core/agent` |
| `@deepseek-ai/dsh-llm` | 本工程 `src/core/llm` |
| `@deepseek-ai/dsh-scope` | 本工程 `src/core/scope` |
| `@deepseek-ai/dsh-session` | 本工程 `src/core/session` |
| `@deepseek-ai/dsh-system-prompt` | 本工程 `src/core/system-prompt` |
| `@deepseek-ai/dsh-tool-call-timeout-policy` | 本工程 `src/guard/timeout-policy` |
| `@deepseek-ai/dsh-user-approval` | 本工程 `src/interaction/user-approval` |
| `@deepseek-ai/dsh-util-values` | 本工程 `src/util/values` |
