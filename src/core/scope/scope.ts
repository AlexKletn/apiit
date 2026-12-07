import type { DefinitionOptions, Endpoint, Operation } from '../endpoint/endpoint.js';
import type { Contract, EndpointTypes, InvocationArgs } from '../executor/executor.js';
import type { Middleware } from '../middleware/middleware.js';
import type {
  ComposedScope, EffectiveDefinition, InheritedInput, ScopeTypes,
} from './scope-composition.js';

/** Core middleware inherited by executions started through a scope. */
export interface ScopeOptions {
  readonly middleware?: readonly Middleware[];
}

/** Creates a child scope with options composed with its parent. */
export type ScopeFactory<F extends EndpointTypes, S extends ScopeTypes, Context, Owner> =
  <const Options extends S['options'] & ScopeOptions>(
    options: Options & Record<Exclude<keyof Options, keyof (S['options'] & ScopeOptions)>, never>,
  ) => Scope<F, S, ComposedScope<S, Context, Options>, Owner>;

type LocalDefinition<S extends ScopeTypes> = (
  'coreDefinition' extends keyof S ? NonNullable<S['coreDefinition']> : S['declaration']
) & DefinitionOptions;

type ExplicitDeclaration<F extends EndpointTypes, S extends ScopeTypes> =
  S extends { readonly explicitDefinition: infer D extends object } ? D
    : F extends { readonly explicitDefinition: infer D extends object } ? D : never;

type ExplicitScopedFactory<F extends EndpointTypes, S extends ScopeTypes, Context, Owner> =
  [ExplicitDeclaration<F, S>] extends [never] ? unknown
    : <Input, Output>(definition: ExplicitDeclaration<F, S> & DefinitionOptions) => Endpoint<
  EffectiveDefinition<S, Context, ExplicitDeclaration<F, S> & DefinitionOptions>,
  Omit<Contract<F, EffectiveDefinition<S, Context, ExplicitDeclaration<F, S>>>, 'input' | 'output'> & {
    readonly input: Input & InheritedInput<S, Context>;
    readonly output: Output;
  },
  Owner
  >;

/** An immutable callable context sharing the executor and lifecycle of its root Host. */
export type Scope<F extends EndpointTypes, S extends ScopeTypes, Context, Owner> = {
  <const T extends LocalDefinition<S>>(
    definition: T & Contract<F, EffectiveDefinition<S, Context, T>>['validation'],
    ...args: InvocationArgs<Contract<F, EffectiveDefinition<S, Context, T>>['input']>
  ): Operation<Contract<F, EffectiveDefinition<S, Context, T>>>;
  readonly scope: ScopeFactory<F, S, Context, Owner>;
  readonly endpoint:
  (<const T extends LocalDefinition<S>>(
    definition: T & Contract<F, EffectiveDefinition<S, Context, T>>['validation'],
  ) => Endpoint<EffectiveDefinition<S, Context, T>,
    Contract<F, EffectiveDefinition<S, Context, T>>, Owner>)
  & ExplicitScopedFactory<F, S, Context, Owner>;
};
