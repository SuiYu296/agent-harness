# workspace/workspace

上游包：`@deepseek-ai/dsh-workspace` @ 0.2.2-alpha.2

Workspace entity registry (ctx.workspaceRegistry): durable workspace records with validated session attachment over the domain data form for the DeepSeek Harness

## 各文件职责

| 文件 | 行数 | 职责 | 运行时导出 | 仅类型导出 |
|---|---|---|---|---|
| `entity.ts` | 223 | Package-private workspace entity: the single {@link Workspace} implementation. Holds a record snapshot that is swapped in place after each durable mutation; every write funnels through the private... | `WorkspaceMoveInvalidError`、`WorkspaceEntity` | `WorkspaceEntityHost` |
| `index.ts` | 910 | Workspace entity registry (`ctx.workspaceRegistry`): durable workspace records, stable registry order, and header-validated session membership over the domain data form. | `WorkspaceId`、`WorkspaceUnknownSessionError`、`WorkspaceActiveSessionError`、`WorkspaceArchivedSessionPinError`、`WorkspaceOrderInvalidError`、`WorkspaceRegistry` 等 | `WorkspaceId`、`SessionActivityRequest`、`ArchiveSessionOptions`、`SessionActivity`、`SessionActivityItem`、`SessionActivityKind` 等 |
| `paths.ts` | 58 | Path canonicalization for workspace identity. | `fullyQualifiedWorkspacePath`、`defaultWorkspaceTitle`、`realpathNormalize` | — |
| `spec.ts` | 85 | The workspace domain declaration: record schema and the `defineDomain` spec the registry opens. The zod schema validates the shipped format at the durability boundary and is the direct source of a... | `workspaceRecord`、`workspaceDomainState`、`workspaceDomainSpec` | `WorkspaceRecord`、`WorkspaceDomainState` |
| `types.ts` | 154 | Public type vocabulary of the workspace entity: the `WorkspaceId` brand and the `Workspace` consumer interface. Types only — the `WorkspaceId` factory lives in `index.ts` (this file carries no runt... | — | `WorkspaceId`、`SessionActivityKindMap`、`SessionActivityKind`、`SessionActivityItem`、`SessionActivity`、`Workspace` |

## 对外依赖（src 之外）

| 依赖 | 说明 |
|---|---|
| `@deepseek-ai/cordis` | npm 依赖，框架本体 |
| `@deepseek-ai/dsh-brand` | 本工程 `src/util/brand` |
| `@deepseek-ai/dsh-session` | 本工程 `src/core/session` |
| `@deepseek-ai/dsh-session-persistence` | 本工程 `src/session/session-persistence` |
| `@deepseek-ai/dsh-storage-domain` | 本工程 `src/storage/storage-domain` |
| `@deepseek-ai/dsh-typert-protocol` | 本工程 `src/typert/protocol` |
