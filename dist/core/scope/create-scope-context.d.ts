import { DefinitionOptions, Operation } from '../endpoint/endpoint.js';
import type { ExecutionOptions } from '../execution/execution.js';
import type { InvocationPreparation } from '../execution/run-execution.js';
import type { Contract, EndpointTypes, Executor } from '../executor/executor.js';
import type { Middleware } from '../middleware/middleware.js';
import type { ScopeTypes } from './scope-composition.js';
interface ScopeOwner<D extends object, F extends EndpointTypes, X extends object, S extends ScopeTypes> {
    readonly executor: Executor<D, F, X, S>;
    owner(): object;
    assertActive(): void;
    invoke<C extends EndpointTypes>(preparation: InvocationPreparation<C>, input: C['input'], options?: ExecutionOptions, middleware?: readonly Middleware[]): Operation<C>;
}
export declare function createScopeContext<D extends object, F extends EndpointTypes, X extends object, S extends ScopeTypes>({ owner, executor, assertActive, invoke, }: ScopeOwner<D, F, X, S>): (definition: D & DefinitionOptions, input: Contract<F, D & DefinitionOptions>["input"], options?: ExecutionOptions) => Operation<Contract<F, D & DefinitionOptions>>;
export {};
