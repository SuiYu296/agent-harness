# agent-harness

从 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 拍平而来的 agent 骨架工程。
上游是多包 monorepo，这里把需要的包**剥壳**成单层目录 `src/<分组>/<包>/*.ts`，导入路径全部改为相对路径，
只保留 `@deepseek-ai/cordis` 与 `@deepseek-ai/schemastery` 作为 npm 依赖。

## 目录

| 路径 | 文件数 | 上游包 | 说明 |
|---|---|---|---|
| `src/attachment/attachment` | 6 | `@deepseek-ai/dsh-attachment` | Durable immutable attachment storage seam for the DeepSeek H |
| `src/core/agent` | 8 | `@deepseek-ai/dsh-agent` | Agent interface, registry, initiator scope, and event vocabu |
| `src/core/agent-loop` | 6 | `@deepseek-ai/dsh-agent-loop` | The concrete agent loop plugin for the DeepSeek Harness |
| `src/core/llm` | 13 | `@deepseek-ai/dsh-llm` | Provider-neutral LLM service interface for the DeepSeek Harn |
| `src/core/scope` | 2 | `@deepseek-ai/dsh-scope` | Scoped-context registration primitive (scope tags, scope-fil |
| `src/core/session` | 10 | `@deepseek-ai/dsh-session` | Event-sourced session store for the DeepSeek Harness |
| `src/core/system-prompt` | 1 | `@deepseek-ai/dsh-system-prompt` | System prompt assembly registry for the DeepSeek Harness |
| `src/core/tools` | 9 | `@deepseek-ai/dsh-tools` | Tool registry and execution pipeline for the DeepSeek Harnes |
| `src/guard/timeout-policy` | 1 | `@deepseek-ai/dsh-tool-call-timeout-policy` | Tool-call timeout policy: a tools/execute wrapper that arms  |
| `src/interaction/user-approval` | 2 | `@deepseek-ai/dsh-user-approval` | User-approval seam (ctx.approval) for the DeepSeek Harness:  |
| `src/session/session-persistence` | 5 | `@deepseek-ai/dsh-session-persistence` | Abstract durable session persistence seam (ctx.sessionPersis |
| `src/session/session-projection` | 2 | `@deepseek-ai/dsh-session-projection` | Session-projection seam: the merge-extensible projection typ |
| `src/storage/storage` | 4 | `@deepseek-ai/dsh-storage` | Storage hub (ctx.storage): named backend registry plus mount |
| `src/storage/storage-domain` | 5 | `@deepseek-ai/dsh-storage-domain` | Domain data form (ctx.storage.domain): schema-validated, eve |
| `src/typert/protocol` | 8 | `@deepseek-ai/dsh-typert-protocol` | Compiler-independent Remote metadata and Typert provider pro |
| `src/util/brand` | 1 | `@deepseek-ai/dsh-brand` | Stateless branded primitive types for the DeepSeek Harness |
| `src/util/crypto` | 1 | `@deepseek-ai/dsh-util-crypto` | Zero-dependency browser-safe UUID and byte-encoding helpers |
| `src/util/package-manifest` | 2 | `@deepseek-ai/dsh-package-manifest` | Shared type declarations for package.json.dsh configuration  |
| `src/util/timeout` | 1 | `@deepseek-ai/dsh-timeout` | Zero-dependency timeout/deadline primitive: clampTimeout, de |
| `src/util/values` | 2 | `@deepseek-ai/dsh-util-values` | Duplicate-install-safe value primitives for the DeepSeek Har |
| `src/workspace/workspace` | 5 | `@deepseek-ai/dsh-workspace` | Workspace entity registry (ctx.workspaceRegistry): durable w |

共 21 个模块、94 个 TS 文件。

## 命令

```sh
npm install          # 安装 cordis / schemastery / zod
npm run check        # tsc --noEmit，只做类型检查
npm run build        # 编译到 dist/
npm start            # 运行 dist/main.js 自检
```

`src/main.ts` 是自检入口：会 import 七个 core 模块并创建一个 Cordis `Context`，
用来证明「相对路径能解析、ESM 能加载、框架本体可用」三件事。

## 与上游的关系

- 溯源信息见 [`UPSTREAM.json`](UPSTREAM.json)：每个目标目录对应哪个上游包、什么版本。
- 本仓库**不含上游 git 历史**（源码来自 zip 快照），升级只能整包替换，不能 `git pull`。
- 源码本身未改动，唯一的例外是所有 `@deepseek-ai/dsh-*` 导入被重写为相对路径。

## 已知差异

- 上游 `packages/core` 现有 10 个包，本工程只取 `agent`、`agent-loop`、`scope`、`session`、
  `system-prompt`、`tools` 六个，另加 `llm`；`tool-executor-*`、`agent-tool-presentation`、
  `agent-default-model` 未纳入。
- 依赖闭包按实际 import 自动展开，因此额外带入了 `typert`、`storage`、`workspace`、
  `attachment`、`interaction`、`guard`、`util` 等支撑模块。

[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)
