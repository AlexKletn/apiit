import { createEndpoint } from '../endpoint/endpoint.js';
import { snapshotDefinition } from '../endpoint/snapshot-definition.js';
export function createScopeContext({ owner, executor, assertActive, invoke, }) {
    const composition = executor.scope;
    let root;
    function createFacade(context) {
        function endpoint(definition) {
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
            return createEndpoint(effective, owner(), {
                prepare: (declared) => (context
                    ? executor.prepare(declared, context.protocol) : executor.prepare(declared)),
            }, invoke, context?.middleware);
        }
        function scope(options) {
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
        function call(definition, input, options) {
            let prepared;
            try {
                prepared = endpoint(definition);
            }
            catch (cause) {
                return invoke({ failure: cause }, input, options);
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
//# sourceMappingURL=create-scope-context.js.map