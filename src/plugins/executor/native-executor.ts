/**
 * NativeToolExecutor —— 把 core 自带的执行管线（ToolExecutionPipeline + executeToolBatch）
 * 包装成 ctx.tools 需要的 ToolExecutor 契约。
 *
 * 上游把它拆成独立包（tool-executor-native），拍平的 core 没带过来，但管线本身在
 * core/tools/{pipeline,batch}.ts 里是完整的，所以这里只做「壳」。
 */
import type { Context } from '@deepseek-ai/cordis'
import { ToolExecutionPipeline } from '../../core/tools/pipeline.ts'
import { executeToolBatch } from '../../core/tools/batch.ts'
import type {
  ToolBatchInput,
  ToolBatchResult,
  ToolExecutor,
  ToolModelInput,
} from '../../core/tools/executor.ts'
import type { ToolDefinition } from '../../core/tools/contracts.ts'

export class NativeToolExecutor implements ToolExecutor {
  private readonly pipeline: ToolExecutionPipeline

  constructor(ctx: Context, private readonly maxParallel = 4) {
    this.pipeline = new ToolExecutionPipeline(ctx)
  }

  /** 把可见工具定义翻译成模型侧的 JSON Schema 列表。 */
  describe(tools: readonly ToolDefinition[]): ToolModelInput {
    return {
      schemas: tools.map((tool) => ({
        name: tool.name,
        description: tool.description,
        parameters: tool.parameters,
      })),
      knownNames: tools.map((tool) => tool.name),
    }
  }

  /** 一整批调用交给 core 的管线：调度、校验、pre/post 策略都在那里。 */
  async execute(input: ToolBatchInput): Promise<ToolBatchResult> {
    return await executeToolBatch(input, this.pipeline, () => input.maxParallelToolCalls ?? this.maxParallel)
  }
}
