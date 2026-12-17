import type { ExecutionError } from './execution-error.js';
export type ExecutionCleanup = (failure?: ExecutionError) => void | Promise<void>;
export declare function createExecutionCleanup(report: (cause: unknown) => void): {
    add: (handler: ExecutionCleanup) => void;
    start: (error?: ExecutionError) => void;
    completed: Promise<void>;
};
