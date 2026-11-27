import { createEndpoint, DefinitionOptions, Operation } from '../endpoint/endpoint.js';
import { snapshotDefinition } from '../endpoint/snapshot-definition.js';
import type { ExecutionOptions } from '../execution/execution.js';
import type { InvocationPreparation } from '../execution/run-execution.js';
import type { Contract, EndpointTypes, Executor } from '../executor/executor.js';
import type { Middleware } from '../middleware/middleware.js';
import type { ScopeTypes } from './scope-composition.js';
import type { ScopeOptions } from './scope.js';

interface ScopeContext<S extends ScopeTypes> {
  readonly protocol: S['context'];
  readonly middleware: readonly Middleware[];
}

interface ScopeOwner<
  D extends object, F extends EndpointTypes, X extends object, S extends ScopeTypes,
> {
  readonly executor: Executor<D, F, X, S>;
  owner(): object;
  assertActive(): void;
  invoke<C extends EndpointTypes>(
    preparation: InvocationPreparation<C>,
    input: C['input'],
    options?: ExecutionOptions,
    middleware?: readonly Middleware[],
  ): Operation<C>;
}

export function createScopeContext<
  D extends object, F extends EndpointTypes, X extends object, S extends ScopeTypes,
>({
  owner, executor, assertActive, invoke,
}: ScopeOwner<D, F, X, S>) {
  type Definition = D & DefinitionOptions;
  type EndpointContract = Contract<F, Definition>;
  const composition = executor.scope;
  let root: { protocol: S['context'] } | undefined;

  function createFacade(context?: ScopeContext<S>) {
    function endpoint(definition: Definition) {
      assertActive();
      let effective = definition;
      if (composition && context) {
        const local = snapshotDefinition(definition);
        effective = {
          ...composition.resolveDefinition(context.protocol, local),
          metadata: local.metadata,
          middleware: local.middleware,
        };
      }
      assertActive();
      return createEndpoint<D, F, Definition>(
        effective,
        owner(),
        {
          prepare: (declared) => (context
            ? executor.prepare(declared, context.protocol) : executor.prepare(declared)),
        },
        invoke,
        context?.middleware,
      );
    }

    function scope(options: S['options'] & ScopeOptions) {
      assertActive();
      const { middleware = [], ...protocol } = snapshotDefinition(options);
      if (!Array.isArray(middleware) || middleware.some((item) => typeof item !== 'function')) {
        throw new TypeError('Scope middleware must be an array of functions');
      }
      if (!composition && Reflect.ownKeys(protocol).length) {
        throw new TypeError('Executor does not support protocol scope options');
      }
      root ??= { protocol: composition?.rootContext() };
      const parent = context ?? root;
      const child = composition?.composeScope(parent.protocol, protocol);
      assertActive();
      return Object.freeze(createFacade({
        protocol: child, middleware: [...context?.middleware ?? [], ...middleware],
      }));
    }

    function call(
      definition: Definition,
      input: EndpointContract['input'],
      options?: ExecutionOptions,
    ) {
      let prepared: ReturnType<typeof endpoint>;
      try {
        prepared = endpoint(definition);
      } catch (cause) {
        return invoke<EndpointContract>({ failure: cause }, input, options);
      }
      return prepared(input, options);
    }

    return Object.defineProperties(call, {
      endpoint: { value: endpoint },
      scope: { value: scope },
    });
  }

  return createFacade();
}
