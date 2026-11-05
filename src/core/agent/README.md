# core/agent

上游包：`@deepseek-ai/dsh-agent` @ 0.2.2-alpha.2

Agent interface, registry, initiator scope, and event vocabulary for the DeepSeek Harness

## 各文件职责

| 文件 | 行数 | 职责 | 运行时导出 | 仅类型导出 |
|---|---|---|---|---|
| `archive-admission.ts` | 39 | The `turn` family of the Workspace registry's archive admission: whether a Session's own Agent is inside a turn, and its cancel when the Session is archived with its work. Installed by the registry... | `installTurnArchiveAdmission` | — |
| `consumed-work.ts` | 110 | How one agent log accounts for the work it consumed. The turn and step vocabulary alone cannot answer this. A turn that stops before its first step leaves a `turn/end` shaped exactly like the balan... | `foldConsumedWork` | `ConsumedWork` |
| `dispatch.ts` | 177 | Agent-scoped dispatch and prompt assembly helpers. The fused dispatcher {@link agentEvents} couples the agent subject to its scope carrier, so the scope key and the payload's `agent` cannot diverge... | `agentCarrier`、`agentEvents`、`emitAgentEvent`、`assembleContextFor` | `AgentSubjectEvent`、`AgentEventDispatch` |
| `index.ts` | 715 | Agent service: live registry, factory delegation, and process-local initiator scope. Concrete creation and driving belong to the loop. | `AgentRegistry`、`AgentModel`、`modelSelectionProjectionDefinition`、`installModelSelection`、`agentCarrier`、`agentEvents` 等 | `AgentSetupCommit`、`AgentSetup`、`CreateAgentOptions`、`ResumeAgentOptions`、`AgentHandle`、`AgentFactory` 等 |
| `model-selection.ts` | 175 | Agent-owned model selection, its durable projection, and scoped switch notices. | `modelSelectionProjectionDefinition`、`AgentModel`、`installModelSelection` | `ModelSelectionProjectionState` |
| `projection.ts` | 60 | Shared pure fold of the Session's turn and step events. | `turnBoundaryProjectionDefinition` | — |
| `runtime-types.ts` | 432 | Public agent types and live-runtime events. Durable transcript facts and turn/step boundaries remain `@deepseek-ai/dsh-session` events. | — | `AgentOptions`、`CancelOptions`、`Model`、`Inbox`、`AgentStatus`、`PreStepDecision` 等 |
| `types.ts` | 124 | Durable agent session-event vocabulary shared with type-only consumers. | — | `Agent`、`InboxTarget`、`InboxState`、`InboxWireState`、`TurnBoundaryProjection`、`ModelSelection` 等 |

## 对外依赖（src 之外）

| 依赖 | 说明 |
|---|---|
| `@deepseek-ai/cordis` | npm 依赖，框架本体 |
| `@deepseek-ai/dsh-brand` | 本工程 `src/util/brand` |
| `@deepseek-ai/dsh-llm` | 本工程 `src/core/llm` |
| `@deepseek-ai/dsh-scope` | 本工程 `src/core/scope` |
| `@deepseek-ai/dsh-session` | 本工程 `src/core/session` |
| `@deepseek-ai/dsh-session-projection` | 本工程 `src/session/session-projection` |
| `@deepseek-ai/dsh-system-prompt` | 本工程 `src/core/system-prompt` |
| `@deepseek-ai/dsh-typert-protocol` | 本工程 `src/typert/protocol` |
| `@deepseek-ai/dsh-util-values` | 本工程 `src/util/values` |
| `@deepseek-ai/dsh-workspace` | 本工程 `src/workspace/workspace` |
