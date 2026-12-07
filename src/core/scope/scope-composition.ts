/** Describes how an executor projects scope options and local declarations into endpoint types. */
export interface ScopeTypes {
  /** Runtime context carried by the executor. */
  readonly context: unknown;
  /** Type-level input representing the accumulated parent context. */
  readonly parent: unknown;
  /** Accepted protocol options and type-level input representing the local options. */
  readonly options: object;
  /** Accepted local endpoint declaration. */
  readonly declaration: object;
  /** Type-level input representing the local endpoint declaration. */
  readonly definition: unknown;
  /** Type-level result of composing parent and options. */
  readonly composed: unknown;
  /** Type-level result of applying the parent to the local definition. */
  readonly effective: unknown;
  /** Additional input fields required by the context for explicitly typed endpoints. */
  readonly inheritedInput: unknown;
  readonly explicitDefinition?: object;
}

/** An executor's protocol-specific operations for deriving scopes and preparing declarations. */
export interface ScopeComposition<D extends object, S extends ScopeTypes> {
  rootContext(): S['context'];
  /** Returns a derived context without mutating the parent or acquiring resources. */
  composeScope(parent: S['context'], options: Readonly<Omit<S['options'], 'middleware'>>): S['context'];
  /** Resolves a local declaration to the definition passed to prepare. */
  resolveDefinition(context: S['context'], local: Readonly<S['declaration']>): D;
}

/** Scope type mapping for executors that use only core middleware inheritance. */
export interface CoreScopeTypes<D extends object> extends ScopeTypes {
  readonly options: Record<never, never>;
  /** Retains the endpoint declaration when only Core middleware is scoped. */
  readonly coreDefinition?: D;
  readonly effective: this['definition'];
}

export type ComposedScope<S extends ScopeTypes, Parent, Options> = (S & {
  readonly parent: Parent;
  readonly options: Options;
})['composed'];

export type EffectiveDefinition<S extends ScopeTypes, Context, Definition> = (S & {
  readonly parent: Context;
  readonly definition: Definition;
})['effective'];

export type InheritedInput<S extends ScopeTypes, Context> = (S & {
  readonly parent: Context;
})['inheritedInput'];
