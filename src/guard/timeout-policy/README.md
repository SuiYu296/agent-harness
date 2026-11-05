# guard/timeout-policy

上游包：`@deepseek-ai/dsh-tool-call-timeout-policy` @ 0.2.2-alpha.2

Tool-call timeout policy: a tools/execute wrapper that arms a per-tool deadline on exec.signal and returns TOOL_TIMEOUT when it wins

## 各文件职责

| 文件 | 行数 | 职责 | 运行时导出 | 仅类型导出 |
|---|---|---|---|---|
| `index.ts` | 82 | Cooperative tool-call timeout enforcer. A tool declares `timeoutMs` and promises to honor `exec.signal`; this wrapper arms that deadline and maps its own expiry to `TOOL_TIMEOUT` without racing or... | `TOOL_TIMEOUT`、`name`、`inject`、`apply` | — |

## 对外依赖（src 之外）

| 依赖 | 说明 |
|---|---|
| `@deepseek-ai/cordis` | npm 依赖，框架本体 |
| `@deepseek-ai/dsh-timeout` | 本工程 `src/util/timeout` |
| `@deepseek-ai/dsh-timeout-guard` | 本工程 `src/（未纳入）` |
| `@deepseek-ai/dsh-tool-call-timeout-policy` | 本工程 `src/guard/timeout-policy` |
| `@deepseek-ai/dsh-tools` | 本工程 `src/core/tools` |
