# util/values

上游包：`@deepseek-ai/dsh-util-values` @ 0.2.2-alpha.2

Duplicate-install-safe value primitives for the DeepSeek Harness

## 各文件职责

| 文件 | 行数 | 职责 | 运行时导出 | 仅类型导出 |
|---|---|---|---|---|
| `index.ts` | 294 | Duplicate-install-safe JSON and immutable-value helpers. @module @deepseek-ai/dsh-util-values | `assertNever`、`snapshotJsonValue`、`isJsonValue`、`deepEqualJson`、`deepFreeze`、`WeakMapWithValues` 等 | `JsonValue` |
| `partial-json.ts` | 667 | Lazily scanned view of one JSON object's top-level fields, built from text that may still be streaming or from an already parsed object. Nothing is scanned until a reader asks; the view remembers e... | `PartialArguments` | `LengthReadOptions` |

## 对外依赖（src 之外）

| 依赖 | 说明 |
|---|---|
| `@deepseek-ai/dsh-util-values` | 本工程 `src/util/values` |
