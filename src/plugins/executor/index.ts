/**
 * 工具执行器的出口。
 *
 * 执行器不是工具：它不理解 web-search 也不理解 get_time，只负责把一批调用
 * 交给 core 的管线（校验 → 调度 → pre/post 策略 → 归一化结果）。所以它单独一个
 * 目录，而不是塞在某个工具下面。
 */
export { NativeToolExecutor } from './native-executor.ts'
