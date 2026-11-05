# core/scope

上游包：`@deepseek-ai/dsh-scope` @ 0.2.2-alpha.2

Scoped-context registration primitive (scope tags, scope-filtered event dispatch) for the DeepSeek Harness

## 各文件职责

| 文件 | 行数 | 职责 | 运行时导出 | 仅类型导出 |
|---|---|---|---|---|
| `index.ts` | 205 | Scoped-context primitive: mint a Cordis context that tags registrations with an opaque identity and build routing-only event carriers for that identity. | `bindScopeParent`、`scopeParentOf`、`scopeChainOf`、`createScope`、`scopeOf`、`scopeTarget` 等 | `ScopeKey`、`Scoped`、`ScopeParentBinding`、`Scope`、`CreateScopeOptions`、`ScopeLayer` |
| `store.ts` | 268 | Shared insertion-ordered storage and effect ownership for scope-aware registries. | `NamedEntries`、`AnonymousEntries`、`ScopedLayers` | `ScopeLayer` |

## 对外依赖（src 之外）

| 依赖 | 说明 |
|---|---|
| `@deepseek-ai/cordis` | npm 依赖，框架本体 |
