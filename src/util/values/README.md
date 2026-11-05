# util/values

上游包：`@deepseek-ai/dsh-util-values` @ 0.2.2-alpha.2

Duplicate-install-safe value primitives for the DeepSeek Harness

## 各文件职责

| 文件 | 行数 | 职责 | 运行时导出 | 仅类型导出 |
|---|---|---|---|---|
| `index.ts` | 294 | Duplicate-install-safe JSON and immutable-value helpers. | `assertNever`、`snapshotJsonValue`、`isJsonValue`、`deepEqualJson`、`deepFreeze`、`WeakMapWithValues` 等 | `JsonValue` |
| `partial-json.ts` | 667 | Lazily scanned view of one JSON object's top-level fields, built from text that may still be streaming or from an already parsed object. Nothing is scanned until a reader asks; the view remembers e... | `PartialArguments` | `LengthReadOptions` |

## 内部文件依赖图

箭头从依赖方指向被依赖方。实线表示值导入或未标记 `type` 的重导出，虚线表示类型依赖；同一对文件存在多种关系时合并展示。能够从 `index.ts` 获取接口或函数，不代表其中的服务在运行时调用了这些函数。

当前依赖图包含本目录的 2 个 TypeScript 文件。

```mermaid
graph LR
    f0["index.ts<br/>Duplicate-install-safe JSON and…"]
    f1["partial-json.ts<br/>Lazily scanned view of one JSON…"]
    f0 -->|重导出| f1
    f1 -->|值导入| f0
```

## 对外依赖（src 之外）

| 依赖 | 说明 |
|---|---|
| `@deepseek-ai/dsh-util-values` | 本工程 `src/util/values` |
