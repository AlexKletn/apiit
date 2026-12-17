import { DefinitionOptions, EndpointFactory, Operation } from '../endpoint/endpoint.js';
import { Execution } from '../execution/execution.js';
import { Subscriber } from '../events/events.js';
import { Contract, EndpointTypes, Executor, InvocationArgs } from '../executor/executor.js';
import type { Middleware } from '../middleware/middleware.js';
import type { ScopeFactory } from '../scope/scope.js';
import type { CoreScopeTypes, ScopeTypes } from '../scope/scope-composition.js';
export type HostState = 'active' | 'disposing' | 'disposed';
export interface Diagnostic {
    readonly severity: 'error';
    readonly source: 'observer' | 'cleanup' | 'executor';
    readonly code: string;
    readonly message: string;
    readonly cause: unknown;
    readonly executionId?: string;
}
export interface HostOptions {
    readonly middleware?: readonly Middleware[];
    readonly diagnostics?: (diagnostic: Diagnostic) => unknown;
}
export type HostEvents = Record<`execution:${'created' | 'completed' | 'failed' | 'cancelled'}`, Execution<unknown>> & {
    state: {
        previous: HostState;
        current: HostState;
    };
};
export type Host<D extends object, F extends EndpointTypes, X extends object, S extends ScopeTypes = CoreScopeTypes<D>> = {
    <const T extends D & DefinitionOptions>(definition: T & Contract<F, T>['validation'], ...args: InvocationArgs<Contract<F, T>['input']>): Operation<Contract<F, T>>;
    readonly endpoint: EndpointFactory<D, F, X, Host<D, F, X, S>>;
    readonly scope: ScopeFactory<F, S, unknown, Host<D, F, X, S>>;
    readonly executor: Executor<D, F, X, S>;
    readonly options: HostOptions;
    readonly state: HostState;
    dispose(): Promise<void>;
    use(middleware: Middleware): () => void;
} & Subscriber<HostEvents> & Readonly<X>;
/** Creates a callable host bound to a protocol executor. */
export declare function host<D extends object, F extends EndpointTypes, X extends object, S extends ScopeTypes = CoreScopeTypes<D>>(executor: Executor<D, F, X, S>, options?: HostOptions): Host<D, F, X, S>;
