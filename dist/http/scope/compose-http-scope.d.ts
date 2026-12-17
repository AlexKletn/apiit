import type { ScopeComposition } from '../../core/index.js';
import type { HttpDefinition } from '../executor/http-contract.js';
import type { HttpTransport } from '../ports/transport.js';
import type { HttpScopeTypes } from './http-scope.js';
export declare function createHttpScopeComposition(capabilities: HttpTransport['capabilities']): ScopeComposition<HttpDefinition, HttpScopeTypes>;
