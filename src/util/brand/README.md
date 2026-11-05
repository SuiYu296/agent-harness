# util/brand

上游包：`@deepseek-ai/dsh-brand` @ 0.2.2-alpha.2

Stateless branded primitive types for the DeepSeek Harness

## 各文件职责

| 文件 | 行数 | 职责 | 运行时导出 | 仅类型导出 |
|---|---|---|---|---|
| `index.ts` | 40 | Duplicate-install-safe nominal primitive helpers. A brand makes structurally identical strings or numbers non-interchangeable at the type level: a `SessionId` cannot be passed where a `ToolCallId`... | `brandString`、`brandNumber` | `Branded`、`BrandedNumber` |

## 内部文件依赖图

箭头从依赖方指向被依赖方。实线表示值导入或未标记 `type` 的重导出，虚线表示类型依赖；同一对文件存在多种关系时合并展示。能够从 `index.ts` 获取接口或函数，不代表其中的服务在运行时调用了这些函数。

当前依赖图包含本目录的 1 个 TypeScript 文件。

```mermaid
graph LR
    f0["index.ts<br/>Duplicate-install-safe nominal…"]
```
