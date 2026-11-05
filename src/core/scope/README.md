# core/scope

上游包：`@deepseek-ai/dsh-scope` @ 0.2.2-alpha.2

Scoped-context registration primitive (scope tags, scope-filtered event dispatch) for the DeepSeek Harness

## 各文件职责

| 文件 | 行数 | 职责 | 运行时导出 | 仅类型导出 |
|---|---|---|---|---|
| `index.ts` | 205 | Scoped-context primitive: mint a Cordis context that tags registrations with an opaque identity and build routing-only event carriers for that identity. | `bindScopeParent`、`scopeParentOf`、`scopeChainOf`、`createScope`、`scopeOf`、`scopeTarget` 等 | `ScopeKey`、`Scoped`、`ScopeParentBinding`、`Scope`、`CreateScopeOptions`、`ScopeLayer` |
| `store.ts` | 268 | Shared insertion-ordered storage and effect ownership for scope-aware registries. | `NamedEntries`、`AnonymousEntries`、`ScopedLayers` | `ScopeLayer` |

## 内部文件依赖图

箭头从依赖方指向被依赖方。实线表示值导入或未标记 `type` 的重导出，虚线表示类型依赖；同一对文件存在多种关系时合并展示。能够从 `index.ts` 获取接口或函数，不代表其中的服务在运行时调用了这些函数。

当前依赖图包含本目录的 2 个 TypeScript 文件。

```mermaid
graph LR
    f0["index.ts<br/>Scoped-context primitive: mint a…"]
    f1["store.ts<br/>Shared insertion-ordered storage…"]
    f0 -->|类型重导出、重导出| f1
    f1 -->|值导入、类型引用| f0
```

## 对外依赖（src 之外）

| 依赖 | 说明 |
|---|---|
| `@deepseek-ai/cordis` | npm 依赖，框架本体 |
