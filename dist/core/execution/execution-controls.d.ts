import type { Execution, ExecutionContext, ExecutionOptions } from './execution.js';
export declare function attachExecutionControls(options: ExecutionOptions, execution: Execution<unknown>, context: ExecutionContext<unknown>): (() => void) | undefined;
