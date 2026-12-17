import { extendFacade } from './extend-facade.js';
import { snapshotDefinition } from './snapshot-definition.js';
export function createEndpoint(definition, owner, executor, invoke, inheritedMiddleware) {
    const declared = snapshotDefinition(definition);
    const prepared = executor.prepare(declared);
    const middleware = inheritedMiddleware
        ? [...inheritedMiddleware, ...declared.middleware ?? []] : declared.middleware;
    const call = (input, options) => (invoke({ prepared }, input, options, middleware));
    Object.defineProperties(call, {
        definition: { value: declared },
        host: { value: owner },
        metadata: { value: declared.metadata ?? Object.freeze({}) },
    });
    extendFacade(call, prepared.extensions);
    return Object.freeze(call);
}
//# sourceMappingURL=endpoint.js.map