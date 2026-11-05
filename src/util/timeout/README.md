# util/timeout

上游包：`@deepseek-ai/dsh-timeout` @ 0.2.2-alpha.2

Zero-dependency timeout/deadline primitive: clampTimeout, deadline, timeoutOf, TimeoutReason (timing + classification only, no termination)

## 各文件职责

| 文件 | 行数 | 职责 | 运行时导出 | 仅类型导出 |
|---|---|---|---|---|
| `index.ts` | 213 | Shared timeout arithmetic, signal fusion, and classification. The library only notifies through abort signals; each capability still owns the mechanism that stops its work and translates timeout re... | `TimeoutReason`、`MAX_TIMER_DELAY_MS`、`clampTimeout`、`deadline`、`idleWatchdog`、`timeoutOf` | `Deadline`、`IdleWatchdog` |

## 内部文件依赖图

箭头从依赖方指向被依赖方。实线表示值导入或未标记 `type` 的重导出，虚线表示类型依赖；同一对文件存在多种关系时合并展示。能够从 `index.ts` 获取接口或函数，不代表其中的服务在运行时调用了这些函数。

当前依赖图包含本目录的 1 个 TypeScript 文件。

```mermaid
graph LR
    f0["index.ts<br/>Shared timeout arithmetic, signal…"]
```
