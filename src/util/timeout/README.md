# util/timeout

上游包：`@deepseek-ai/dsh-timeout` @ 0.2.2-alpha.2

Zero-dependency timeout/deadline primitive: clampTimeout, deadline, timeoutOf, TimeoutReason (timing + classification only, no termination)

## 各文件职责

| 文件 | 行数 | 职责 | 运行时导出 | 仅类型导出 |
|---|---|---|---|---|
| `index.ts` | 213 | Shared timeout arithmetic, signal fusion, and classification. The library only notifies through abort signals; each capability still owns the mechanism that stops its work and translates timeout re... | `TimeoutReason`、`MAX_TIMER_DELAY_MS`、`clampTimeout`、`deadline`、`idleWatchdog`、`timeoutOf` | `Deadline`、`IdleWatchdog` |
