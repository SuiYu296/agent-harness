# util/brand

上游包：`@deepseek-ai/dsh-brand` @ 0.2.2-alpha.2

Stateless branded primitive types for the DeepSeek Harness

## 各文件职责

| 文件 | 行数 | 职责 | 运行时导出 | 仅类型导出 |
|---|---|---|---|---|
| `index.ts` | 40 | Duplicate-install-safe nominal primitive helpers. A brand makes structurally identical strings or numbers non-interchangeable at the type level: a `SessionId` cannot be passed where a `ToolCallId`... | `brandString`、`brandNumber` | `Branded`、`BrandedNumber` |
