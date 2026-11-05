# core/tools

上游包：`@deepseek-ai/dsh-tools` @ 0.2.2-alpha.2

Tool registry and execution pipeline for the DeepSeek Harness

## 各文件职责

| 文件 | 行数 | 职责 | 运行时导出 | 仅类型导出 |
|---|---|---|---|---|
| `batch.ts` | 286 | Schedules one assistant step's tool calls. Exclusive calls form barriers; parallel calls use a bounded rolling pool and are reclassified before start. Dispatch may overlap, while policy, results, a... | `executeToolBatch` | — |
| `contracts.ts` | 392 | Tool definitions and invocation data shared by registries and executors. @module | `RUN_CODE_NAME`、`ToolActivationError`、`TOOL_ABORTED`、`TOOL_ABORTED_BEFORE_DISPATCH`、`ToolNotFoundError`、`ToolOutputError` | `ToolOutputDefinition`、`ToolDefinition`、`ToolActivationContext`、`ToolRegistrationOptions`、`ResolvedToolSet`、`ToolResult` 等 |
| `events.ts` | 59 | Tool contribution changes and shared execution policy events. @module | — | — |
| `executor.ts` | 103 | Model tool descriptions and complete batch execution owned by plugins. @module | `ToolBatchExecutionError`、`ToolExecutorUnavailableError` | `ToolModelInput`、`ToolPromptSection`、`ToolBatchInput`、`ToolCallResult`、`ToolBatchResult`、`ToolExecutor` |
| `index.ts` | 413 | Tool definitions and scoped dispatch to plugin-owned executors. @module | `ToolsService`、`ToolRuntime`、`*` | — |
| `json-schema.ts` | 657 | Enforced JSON Schema subset shared by tool outputs, generated PTC mode types, subagents, and workflows. The subset accepts any JSON root, an annotation-only schema for unconstrained JSON, one scala... | `JsonSchemaError`、`isPlainJsonRecord`、`isJsonSchemaRecord`、`isPlainJsonArray`、`assertSupportedJsonSchema`、`assertObjectJsonSchema` 等 | `JsonSchemaScalar`、`JsonSchemaType`、`JsonSchemaNode`、`ObjectJsonSchema` |
| `pipeline.ts` | 772 | Shared tool invocation policy, cancellation, and result settlement. @module | `ToolExecutionPipeline`、`toolErrorMessage`、`executeToolBatch` | `ToolExecutionSource`、`ScheduledToolPreparation`、`ScheduledToolDispatch` |
| `presentation.ts` | 390 | Tool render-intent vocabulary: the provider-neutral types a tool declares via `ToolDefinition.presentCall`/`ToolDefinition.presentResult` to say how one of its calls renders in a UI (an editor's to... | — | `ToolCallKind`、`FileLocation`、`FileDiff`、`ToolCallView`、`GenericCallView`、`TerminalCallView` 等 |
| `schema.ts` | 647 | Unified JSON-value schema DSL, inference, compilation, and tool definition helpers. @module dsh-tools/schema | `valueSchemaSpecToJsonSchema`、`parameterSchemaSpecToJsonSchema`、`ToolArgsError`、`validateArgs`、`defineTool`、`projectToolSchema` | `ValueSchemaAnnotations`、`StringValueSchemaSpec`、`NumberValueSchemaSpec`、`IntegerValueSchemaSpec`、`BooleanValueSchemaSpec`、`NullValueSchemaSpec` 等 |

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
