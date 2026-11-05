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

## 内部文件依赖图

箭头从依赖方指向被依赖方。实线表示值导入或未标记 `type` 的重导出，虚线表示类型依赖；同一对文件存在多种关系时合并展示。能够从 `index.ts` 获取接口或函数，不代表其中的服务在运行时调用了这些函数。

当前依赖图包含本目录的 5 个 TypeScript 文件。

```mermaid
graph LR
    f0["entity.ts<br/>Package-private workspace entity…"]
    f1["index.ts<br/>Workspace entity registry…"]
    f2["paths.ts<br/>Path canonicalization for…"]
    f3["spec.ts<br/>The workspace domain declaration…"]
    f4["types.ts<br/>Public type vocabulary of the…"]
    f0 -->|值导入| f2
    f0 -.->|类型引用| f3
    f0 -.->|类型引用| f4
    f1 -->|值导入、类型引用、重导出| f0
    f1 -->|值导入、重导出| f2
    f1 -->|值导入、类型引用、类型重导出、重导出| f3
    f1 -.->|类型引用、类型重导出| f4
    f3 -.->|类型引用| f4
```

## 对外依赖（src 之外）

| 依赖 | 说明 |
|---|---|
| `@deepseek-ai/cordis` | npm 依赖，框架本体 |
| `@deepseek-ai/dsh-brand` | 本工程 `src/util/brand` |
| `@deepseek-ai/dsh-session` | 本工程 `src/core/session` |
| `@deepseek-ai/dsh-session-persistence` | 本工程 `src/session/session-persistence` |
| `@deepseek-ai/dsh-storage-domain` | 本工程 `src/storage/storage-domain` |
| `@deepseek-ai/dsh-typert-protocol` | 本工程 `src/typert/protocol` |
