import type { CoreScopeTypes, ScopeComposition, ScopeTypes } from '../scope/scope-composition.js';
import type { ExecutionError } from '../execution/execution-error.js';
import type { Execution, ExecutionContext, ExecutionOptions } from '../execution/execution.js';

/** Connects an executor's declaration to its types for each individual endpoint. */
export interface EndpointTypes {
  readonly definition: unknown;
  readonly validation?: unknown;
  /** Declaration shape for executors that support caller-supplied input and output types. */
  readonly explicitDefinition?: object;
  readonly input: unknown;
  readonly output: unknown;
  readonly events: object;
  readonly error: ExecutionError;
  readonly endpoint: object;
  readonly execution: object;
}

/** Binds an executor’s type mapping to a concrete endpoint declaration. */
export type Contract<F extends EndpointTypes, D> = F & { readonly definition: D };

/** Arguments for a call, with optional input when its type permits omission. */
export type InvocationArgs<Input> = [Input] extends [void]
  ? [input?: undefined, options?: ExecutionOptions]
  : undefined extends Input
    ? [input?: Input, options?: ExecutionOptions]
    : [input: Input, options?: ExecutionOptions];

/** Resources acquired while building an execution extension belong to this invocation. */
export type ExecutionExtensionContext = Pick<ExecutionContext<unknown>, 'signal' | 'onCleanup'>;

type ProtocolErrorCheck<Failure extends ExecutionError> = ExecutionError extends Failure
  ? { isProtocolError?(error: ExecutionError): boolean }
  : { isProtocolError(error: ExecutionError): error is Extract<Failure, ExecutionError<'protocol'>> };

type RequiredExtensions<Extensions extends object, Providers extends object> =
  Record<never, never> extends Extensions ? Providers : Required<Providers>;

type ExecutionExtensionFactory<C extends EndpointTypes> = (
  execution: Pick<Execution<C['output']>, 'result'>,
  input: C['input'],
  resources: ExecutionExtensionContext,
) => C['execution'];

/** Executable protocol behavior and extension hooks for a prepared endpoint. */
export type PreparedEndpoint<C extends EndpointTypes> = {
  execute(input: C['input'], context: ExecutionContext<C['output'], C['events']>):
  void | Promise<void>;
} & ProtocolErrorCheck<C['error']>
& RequiredExtensions<C['endpoint'], { readonly extensions?: C['endpoint'] }>
& RequiredExtensions<C['execution'], { extendExecution?: ExecutionExtensionFactory<C> }>;

/** Prepares endpoints and can supply protocol scopes and manage disposable resources. */
export type Executor<
  Definition extends object,
  F extends EndpointTypes,
  Extensions extends object = Record<never, never>,
  S extends ScopeTypes = CoreScopeTypes<Definition>,
> = {
  prepare<D extends Definition>(
    definition: Readonly<D>, scope?: S['context'],
  ): PreparedEndpoint<Contract<F, D>>;
  readonly scope?: ScopeComposition<Definition, S>;
  readonly extensions?: Extensions;
  dispose?(): void | Promise<void>;
} & RequiredExtensions<Extensions, { readonly extensions?: Extensions }>;
