# session/session-projection

上游包：`@deepseek-ai/dsh-session-projection` @ 0.2.2-alpha.2

Session-projection seam: the merge-extensible projection type table, the provider contract, and the ctx.sessionProjections registry serving whole current values of log-derived per-session state

## 各文件职责

| 文件 | 行数 | 职责 | 运行时导出 | 仅类型导出 |
|---|---|---|---|---|
| `index.ts` | 869 | Service Definition and drive registry for the session-projection capability seam: the merge-extensible client-view type table, the `ProjectionDefinition` state-driven computation unit contract, and... | `SessionProjectionRegistry` | `ProjectionHandle`、`ProjectionDefinition`、`ProjectionChangeListener`、`ProjectionKeySelection`、`ProjectionSnapshot`、`ProjectionCheckpointRow` 等 |
| `types.ts` | 74 | Pure-type outlet of the session-projection Service Definition: the one projection type table, importable from client aggregates without dragging the host-side cordis Context merges of the package r... | — | `SessionProjectionSummaryExcluded`、`SessionProjectionMap`、`SessionProjectionViewValue`、`SessionProjectionViewValues`、`SessionProjectionSummaryExcludedKey`、`SessionProjectionSummaryValues` |

## 内部文件依赖图

箭头从依赖方指向被依赖方。实线表示值导入或未标记 `type` 的重导出，虚线表示类型依赖；同一对文件存在多种关系时合并展示。能够从 `index.ts` 获取接口或函数，不代表其中的服务在运行时调用了这些函数。

当前依赖图包含本目录的 2 个 TypeScript 文件。

```mermaid
graph LR
    f0["index.ts<br/>Service Definition and drive…"]
    f1["types.ts<br/>Pure-type outlet of the…"]
    f0 -.->|类型引用、类型重导出| f1
```

## 对外依赖（src 之外）

| 依赖 | 说明 |
|---|---|
| `@deepseek-ai/cordis` | npm 依赖，框架本体 |
| `@deepseek-ai/dsh-session` | 本工程 `src/core/session` |
