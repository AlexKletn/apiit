import type { EndpointTypes, PreparedEndpoint } from '../executor/executor.js';
import { Middleware } from '../middleware/middleware.js';
import type { Execution, ExecutionContext } from './execution.js';
export type InvocationPreparation<C extends EndpointTypes> = {
    prepared: PreparedEndpoint<C>;
} | {
    failure: unknown;
};
export declare function runExecution<C extends EndpointTypes>(preparation: InvocationPreparation<C>, input: C['input'], middleware: readonly Middleware[], execution: Execution<C['output']>, context: ExecutionContext<C['output']>): Promise<void>;
