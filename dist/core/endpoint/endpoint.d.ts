import type { InvocationPreparation } from '../execution/run-execution.js';
import type { CoreExecutionError } from '../execution/execution-error.js';
import type { Execution, ExecutionOptions } from '../execution/execution.js';
import type { Contract, EndpointTypes, Executor, InvocationArgs } from '../executor/executor.js';
import type { Host } from '../host/host.js';
import type { Middleware } from '../middleware/middleware.js';
export interface DefinitionOptions {
    readonly metadata?: Readonly<Record<PropertyKey, unknown>>;
    readonly middleware?: readonly Middleware[];
}
export type Operation<C extends EndpointTypes> = Execution<C['output'], C['events'], CoreExecutionError | C['error']> & Readonly<C['execution']>;
export type Endpoint<D, C extends EndpointTypes, H> = {
    (...args: InvocationArgs<C['input']>): Operation<C>;
    readonly host: H;
    readonly definition: Readonly<D>;
    readonly metadata: Readonly<Record<PropertyKey, unknown>>;
} & Readonly<C['endpoint']>;
export type ExplicitEndpointFactory<D extends object, F extends EndpointTypes, X extends object, Owner = Host<D, F, X>> = F extends {
    readonly explicitDefinition: infer Declaration extends D;
} ? <Input, Output>(definition: Declaration & DefinitionOptions) => Endpoint<Declaration & DefinitionOptions, Omit<Contract<F, Declaration>, 'input' | 'output'> & {
    readonly input: Input;
    readonly output: Output;
}, Owner> : unknown;
export type EndpointFactory<D extends object, F extends EndpointTypes, X extends object, Owner = Host<D, F, X>> = (<const T extends D & DefinitionOptions>(definition: T & Contract<F, T>['validation']) => Endpoint<T, Contract<F, T>, Owner>) & ExplicitEndpointFactory<D, F, X, Owner>;
export declare function createEndpoint<D extends object, F extends EndpointTypes, T extends D & DefinitionOptions>(definition: T, owner: object, executor: Pick<Executor<D, F>, 'prepare'>, invoke: (preparation: InvocationPreparation<Contract<F, T>>, input: Contract<F, T>['input'], options: ExecutionOptions | undefined, middleware: readonly Middleware[] | undefined) => Operation<Contract<F, T>>, inheritedMiddleware?: readonly Middleware[]): (input: Contract<F, T>['input'], options?: ExecutionOptions) => Operation<Contract<F, T>>;
