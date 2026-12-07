import type { InvocationPreparation } from '../execution/run-execution.js';
import type { CoreExecutionError } from '../execution/execution-error.js';
import type { Execution, ExecutionOptions } from '../execution/execution.js';
import type {
  Contract, EndpointTypes, Executor, InvocationArgs,
} from '../executor/executor.js';
import type { Host } from '../host/host.js';
import type { Middleware } from '../middleware/middleware.js';
import { extendFacade } from './extend-facade.js';
import { snapshotDefinition } from './snapshot-definition.js';

/** Metadata and middleware shared by endpoint declarations across protocols. */
export interface DefinitionOptions {
  readonly metadata?: Readonly<Record<PropertyKey, unknown>>;
  readonly middleware?: readonly Middleware[];
}

/** A running endpoint invocation with the execution extensions supplied by its executor. */
export type Operation<C extends EndpointTypes> = Execution<C['output'], C['events'], CoreExecutionError | C['error']>
& Readonly<C['execution']>;

/** A callable endpoint with a captured declaration, input and output types, and its owning Host. */
export type Endpoint<D, C extends EndpointTypes, H> = {
  (...args: InvocationArgs<C['input']>): Operation<C>;
  readonly host: H;
  readonly definition: Readonly<D>;
  readonly metadata: Readonly<Record<PropertyKey, unknown>>;
} & Readonly<C['endpoint']>;

/** Declares endpoints with explicit input and output types, where supported. */
export type ExplicitEndpointFactory<
  D extends object, F extends EndpointTypes, X extends object, Owner = Host<D, F, X>,
> = F extends { readonly explicitDefinition: infer Declaration extends D }
  ? <Input, Output>(definition: Declaration & DefinitionOptions) => Endpoint<
Declaration & DefinitionOptions,
Omit<Contract<F, Declaration>, 'input' | 'output'> & {
  readonly input: Input; readonly output: Output;
},
Owner
>
  : unknown;

/** Creates endpoints with inferred types or explicit types where supported. */
export type EndpointFactory<
  D extends object, F extends EndpointTypes, X extends object, Owner = Host<D, F, X>,
> = (<const T extends D & DefinitionOptions>(definition: T & Contract<F, T>['validation']) =>
Endpoint<T, Contract<F, T>, Owner>) & ExplicitEndpointFactory<D, F, X, Owner>;

export function createEndpoint<
  D extends object,
  F extends EndpointTypes,
  T extends D & DefinitionOptions,
>(
  definition: T,
  owner: object,
  executor: Pick<Executor<D, F>, 'prepare'>,
  invoke: (
    preparation: InvocationPreparation<Contract<F, T>>,
    input: Contract<F, T>['input'],
    options: ExecutionOptions | undefined,
    middleware: readonly Middleware[] | undefined,
  ) => Operation<Contract<F, T>>,
  inheritedMiddleware?: readonly Middleware[],
) {
  const declared = snapshotDefinition(definition);
  const prepared = executor.prepare<T>(declared);
  const middleware = inheritedMiddleware
    ? [...inheritedMiddleware, ...declared.middleware ?? []] : declared.middleware;
  const call = (input: Contract<F, T>['input'], options?: ExecutionOptions) => (
    invoke({ prepared }, input, options, middleware)
  );
  Object.defineProperties(call, {
    definition: { value: declared },
    host: { value: owner },
    metadata: { value: declared.metadata ?? Object.freeze({}) },
  });
  extendFacade(call, prepared.extensions);
  return Object.freeze(call);
}
